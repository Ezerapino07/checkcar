const express = require('express');
const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../database');
const { generateToken, authMiddleware } = require('../middleware/auth');
const limits = require('../middleware/rateLimits');
const { ah, str, badRequest, HttpError, logActivity } = require('../lib/http');
const sec = require('../lib/security');
const email = require('../services/email');
const { config } = require('../config');
const { tenantPayload } = require('./tenant');

const router = express.Router();
const BCRYPT_ROUNDS = 12;
// Hash de referencia para comparar aunque el usuario no exista (mismo tiempo de respuesta)
const DUMMY_HASH = bcrypt.hashSync('dummy-password-para-tiempo-constante', BCRYPT_ROUNDS);

const userPayload = u => ({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol });

async function sessionPayload(userId) {
  const r = await pool.query(
    `SELECT u.*, t.id AS t_id FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE u.id = $1`,
    [userId]
  );
  const u = r.rows[0];
  return { token: generateToken(u), user: userPayload(u), tenant: await tenantPayload(u.tenant_id) };
}

// Los emails no deben romper la operación principal: se registra el error y se informa
async function trySend(template, to, data) {
  try {
    await email.sendTemplate(template, to, data);
    return true;
  } catch (err) {
    console.error(`Error enviando email "${template}" a ${to}:`, err.message);
    return false;
  }
}

// ============================================================
// POST /api/auth/register — Nuevo concesionario + usuario admin.
// La cuenta queda pendiente hasta confirmar el email.
// ============================================================
router.post('/register', limits.register, ah(async (req, res) => {
  const concesionario = str(req.body.concesionario, { required: true, max: 120, field: 'concesionario' });
  const nombre = str(req.body.nombre, { required: true, max: 120, field: 'nombre' });
  const mail = sec.normalizeEmail(req.body.email);
  const password = req.body.password;

  const emailError = await sec.validateEmail(mail);
  if (emailError) throw badRequest(emailError);

  const existing = await pool.query('SELECT id, nombre, email_verified, password_hash FROM users WHERE LOWER(email) = $1', [mail]);
  if (existing.rows.length) {
    const u = existing.rows[0];
    if (!u.email_verified && u.password_hash) {
      const token = await sec.createAuthToken(u.id, 'verify_email');
      await trySend('verify', mail, { nombre: u.nombre, token });
      throw new HttpError(409, 'Ese email ya está registrado pero falta confirmarlo. Te reenviamos el email de confirmación.');
    }
    throw new HttpError(409, 'Ya existe una cuenta con ese email. Iniciá sesión o restablecé tu contraseña.');
  }

  const pwError = await sec.validatePassword(password, { email: mail, nombre });
  if (pwError) throw badRequest(pwError);
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // Sin proveedor de email (producción): la cuenta queda activa al momento
  const autoVerify = !config.emailEnabled;
  const { userId, token } = await withTransaction(async db => {
    const t = await db.query('INSERT INTO tenants (nombre, email) VALUES ($1, $2) RETURNING id', [concesionario, mail]);
    const u = await db.query(
      `INSERT INTO users (tenant_id, nombre, email, password_hash, rol, email_verified, password_changed_at, last_login_at)
       VALUES ($1, $2, $3, $4, 'admin', $5, NOW(), CASE WHEN $5 THEN NOW() END) RETURNING id`,
      [t.rows[0].id, nombre, mail, hash, autoVerify]
    );
    await db.query(
      `INSERT INTO activity_log (tenant_id, user_id, user_name, action, entity_type)
       VALUES ($1, $2, $3, $4, 'tenant')`,
      [t.rows[0].id, u.rows[0].id, nombre, `Creó el concesionario "${concesionario}"`]
    );
    return { userId: u.rows[0].id, token: autoVerify ? null : await sec.createAuthToken(u.rows[0].id, 'verify_email', db) };
  });

  if (autoVerify) return res.status(201).json({ verified: true, ...(await sessionPayload(userId)) });

  const emailSent = await trySend('verify', mail, { nombre, token });
  res.status(201).json({ pendingVerification: true, email: mail, emailSent, userId });
}));

// ============================================================
// POST /api/auth/login
// ============================================================
router.post('/login', limits.loginPerIp, limits.loginPerAccount, ah(async (req, res) => {
  const mail = sec.normalizeEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!mail || !password) throw badRequest('Ingresá tu email y contraseña');

  const r = await pool.query(
    `SELECT u.*, t.activo AS tenant_activo FROM users u JOIN tenants t ON t.id = u.tenant_id
     WHERE LOWER(u.email) = $1`,
    [mail]
  );
  const u = r.rows[0];
  const ok = await bcrypt.compare(password.slice(0, 128), u?.password_hash || DUMMY_HASH);
  if (!u || !u.password_hash || !ok) throw new HttpError(401, 'Email o contraseña incorrectos');

  if (!u.email_verified && !config.emailEnabled) {
    // Modo sin email: las cuentas que quedaron pendientes se activan al ingresar con la contraseña correcta
    await pool.query('UPDATE users SET email_verified = true WHERE id = $1', [u.id]);
  } else if (!u.email_verified) {
    return res.status(403).json({ error: 'Tenés que confirmar tu email antes de ingresar. Revisá tu bandeja de entrada (y spam).', code: 'EMAIL_NOT_VERIFIED' });
  }
  if (!u.activo) throw new HttpError(403, 'Tu usuario está desactivado. Consultá con el administrador del concesionario.');
  if (!u.tenant_activo) throw new HttpError(403, 'La cuenta del concesionario está suspendida.');

  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [u.id]);
  await pool.query(
    `INSERT INTO activity_log (tenant_id, user_id, user_name, action, entity_type) VALUES ($1, $2, $3, 'Inició sesión', 'auth')`,
    [u.tenant_id, u.id, u.nombre]
  );
  res.json(await sessionPayload(u.id));
}));

// POST /api/auth/resend-verification — { email } (respuesta genérica)
router.post('/resend-verification', limits.emailActions, ah(async (req, res) => {
  const mail = sec.normalizeEmail(req.body.email);
  const r = await pool.query(
    'SELECT id, nombre FROM users WHERE LOWER(email) = $1 AND email_verified = false AND password_hash IS NOT NULL',
    [mail]
  );
  if (r.rows.length) {
    const token = await sec.createAuthToken(r.rows[0].id, 'verify_email');
    await trySend('verify', mail, { nombre: r.rows[0].nombre, token });
  }
  res.json({ message: 'Si hay una cuenta pendiente con ese email, te enviamos un nuevo enlace de confirmación.' });
}));

// POST /api/auth/verify-email — { token } → confirma y deja la sesión iniciada
router.post('/verify-email', limits.tokenActions, ah(async (req, res) => {
  const userId = await sec.consumeAuthToken(req.body.token, 'verify_email');
  if (!userId) throw badRequest('El enlace de confirmación no es válido o ya venció. Pedí uno nuevo desde el inicio de sesión.');
  await pool.query('UPDATE users SET email_verified = true, last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [userId]);
  res.json(await sessionPayload(userId));
}));

// GET /api/auth/options — capacidades públicas que la pantalla de ingreso necesita conocer
router.get('/options', (req, res) => res.json({ emailEnabled: config.emailEnabled }));

// POST /api/auth/forgot-password — { email } (respuesta genérica para no revelar cuentas)
router.post('/forgot-password', limits.emailActions, ah(async (req, res) => {
  const mail = sec.normalizeEmail(req.body.email);
  if (!mail) throw badRequest('Ingresá tu email');
  const r = await pool.query(
    'SELECT id, nombre FROM users WHERE LOWER(email) = $1 AND activo = true AND password_hash IS NOT NULL',
    [mail]
  );
  if (!config.emailEnabled) {
    return res.json({ noEmail: true, message: 'Para recuperar el acceso pedile al administrador de tu concesionario que te genere un enlace desde Configuración → Usuarios.' });
  }
  if (r.rows.length) {
    const token = await sec.createAuthToken(r.rows[0].id, 'reset_password');
    await trySend('reset', mail, { nombre: r.rows[0].nombre, token });
  }
  res.json({ message: 'Si el email está registrado, te enviamos un enlace para restablecer la contraseña. Revisá también la carpeta de spam.' });
}));

// GET /api/auth/token-info?type=reset_password|invite&token= — datos para mostrar el formulario
router.get('/token-info', limits.tokenActions, ah(async (req, res) => {
  const type = ['reset_password', 'invite'].includes(req.query.type) ? req.query.type : null;
  const info = type && await sec.peekAuthToken(String(req.query.token || ''), type);
  if (!info) throw badRequest('El enlace no es válido o ya venció.');
  res.json({ email: info.email, nombre: info.nombre });
}));

// Fija una contraseña nueva a partir de un token (recuperación o invitación)
async function setPasswordWithToken(type, token, password) {
  const info = await sec.peekAuthToken(token, type);
  if (!info) throw badRequest('El enlace no es válido o ya venció. Pedí uno nuevo.');
  const pwError = await sec.validatePassword(password, { email: info.email, nombre: info.nombre });
  if (pwError) throw badRequest(pwError);
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const userId = await sec.consumeAuthToken(token, type);
  if (!userId) throw badRequest('El enlace ya fue usado.');
  await pool.query(
    `UPDATE users SET password_hash = $1, email_verified = true, token_version = token_version + 1,
       password_changed_at = NOW(), updated_at = NOW() WHERE id = $2`,
    [hash, userId]
  );
  return { userId, info };
}

// POST /api/auth/reset-password — { token, password }
router.post('/reset-password', limits.tokenActions, ah(async (req, res) => {
  const { userId, info } = await setPasswordWithToken('reset_password', req.body.token, req.body.password);
  await trySend('passwordChanged', info.email, { nombre: info.nombre });
  const u = (await pool.query('SELECT tenant_id, nombre FROM users WHERE id = $1', [userId])).rows[0];
  await pool.query(
    `INSERT INTO activity_log (tenant_id, user_id, user_name, action, entity_type) VALUES ($1, $2, $3, 'Restableció su contraseña', 'auth')`,
    [u.tenant_id, userId, u.nombre]
  );
  res.json({ message: 'Listo, tu contraseña se actualizó. Ya podés iniciar sesión.' });
}));

// POST /api/auth/accept-invite — { token, password } → activa la cuenta e inicia sesión
router.post('/accept-invite', limits.tokenActions, ah(async (req, res) => {
  const { userId } = await setPasswordWithToken('invite', req.body.token, req.body.password);
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [userId]);
  res.json(await sessionPayload(userId));
}));

// ============================================================
// Rutas con sesión iniciada
// ============================================================
router.get('/me', authMiddleware, ah(async (req, res) => {
  const { token, ...rest } = await sessionPayload(req.user.id);
  res.json(rest);
}));

// PUT /api/auth/profile — { nombre }
router.put('/profile', authMiddleware, ah(async (req, res) => {
  const nombre = str(req.body.nombre, { required: true, max: 120, field: 'nombre' });
  await pool.query('UPDATE users SET nombre = $1, updated_at = NOW() WHERE id = $2', [nombre, req.user.id]);
  res.json({ success: true, nombre });
}));

// PUT /api/auth/password — { current_password, new_password } → devuelve un token nuevo
router.put('/password', authMiddleware, limits.tokenActions, ah(async (req, res) => {
  const r = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  const ok = await bcrypt.compare(String(req.body.current_password || '').slice(0, 128), r.rows[0]?.password_hash || DUMMY_HASH);
  if (!ok) throw badRequest('La contraseña actual no es correcta');
  if (req.body.current_password === req.body.new_password) throw badRequest('La nueva contraseña tiene que ser distinta de la actual');
  const pwError = await sec.validatePassword(req.body.new_password, { email: req.user.email, nombre: req.user.nombre });
  if (pwError) throw badRequest(pwError);
  const hash = await bcrypt.hash(req.body.new_password, BCRYPT_ROUNDS);
  await pool.query(
    `UPDATE users SET password_hash = $1, token_version = token_version + 1, password_changed_at = NOW(), updated_at = NOW()
     WHERE id = $2`,
    [hash, req.user.id]
  );
  await logActivity(req, 'Cambió su contraseña', 'auth');
  await trySend('passwordChanged', req.user.email, { nombre: req.user.nombre });
  res.json({ token: (await sessionPayload(req.user.id)).token });
}));

// POST /api/auth/logout-all — invalida todas las sesiones abiertas del usuario
router.post('/logout-all', authMiddleware, ah(async (req, res) => {
  await pool.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [req.user.id]);
  await logActivity(req, 'Cerró todas sus sesiones', 'auth');
  res.json({ success: true });
}));

module.exports = router;
module.exports.trySend = trySend;
module.exports.BCRYPT_ROUNDS = BCRYPT_ROUNDS;
