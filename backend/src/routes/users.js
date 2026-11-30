// ============================================================
// Usuarios del concesionario (solo administradores).
// Los usuarios nuevos se invitan por email y eligen su propia contraseña.
// ============================================================
const express = require('express');
const { pool, withTransaction } = require('../database');
const { authMiddleware, adminOnly } = require('../middleware/auth');
const limits = require('../middleware/rateLimits');
const { ah, str, oneOf, id, badRequest, notFound, HttpError, logActivity } = require('../lib/http');
const sec = require('../lib/security');
const { trySend } = require('./auth');
const email = require('../services/email');
const { config } = require('../config');

const router = express.Router();
router.use(authMiddleware, adminOnly);

const ROLES = ['admin', 'vendedor'];

const publicUser = u => ({
  id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, activo: u.activo,
  estado: !u.password_hash ? 'invitado' : !u.activo ? 'inactivo' : 'activo',
  last_login_at: u.last_login_at, created_at: u.created_at,
});

async function getTenantUser(req) {
  const r = await pool.query('SELECT * FROM users WHERE id = $1 AND tenant_id = $2', [id(req.params.id, 'Usuario'), req.user.tenantId]);
  if (!r.rows.length) throw notFound('Usuario no encontrado');
  return r.rows[0];
}

async function activeAdminsExcept(tenantId, userId) {
  const r = await pool.query(
    `SELECT COUNT(*)::int AS n FROM users WHERE tenant_id = $1 AND rol = 'admin' AND activo = true
     AND password_hash IS NOT NULL AND id <> $2`,
    [tenantId, userId]
  );
  return r.rows[0].n;
}

// Envía la invitación por email. Si no hay email (o falla el envío) devuelve el
// enlace al administrador para que se lo pase al usuario por otro medio.
async function sendInvite(req, user) {
  const tenant = (await pool.query('SELECT nombre FROM tenants WHERE id = $1', [req.user.tenantId])).rows[0];
  const token = await sec.createAuthToken(user.id, 'invite');
  const emailSent = config.emailEnabled
    ? await trySend('invite', user.email, { nombre: user.nombre, token, invitadoPor: req.user.nombre, concesionario: tenant.nombre })
    : false;
  return { emailSent, ...(emailSent ? {} : { link: email.link('/aceptar-invitacion', token) }) };
}

// GET /api/users
router.get('/', ah(async (req, res) => {
  const r = await pool.query('SELECT * FROM users WHERE tenant_id = $1 ORDER BY created_at', [req.user.tenantId]);
  res.json(r.rows.map(publicUser));
}));

// POST /api/users/invite — { nombre, email, rol }
router.post('/invite', limits.emailActions, ah(async (req, res) => {
  const nombre = str(req.body.nombre, { required: true, max: 120, field: 'nombre' });
  const rol = oneOf(req.body.rol, ROLES, { field: 'rol', fallback: 'vendedor' });
  const mail = sec.normalizeEmail(req.body.email);
  const emailError = await sec.validateEmail(mail);
  if (emailError) throw badRequest(emailError);

  const exists = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [mail]);
  if (exists.rows.length) throw new HttpError(409, 'Ya existe un usuario con ese email');

  const user = await withTransaction(async db => {
    const r = await db.query(
      `INSERT INTO users (tenant_id, nombre, email, password_hash, rol, email_verified)
       VALUES ($1, $2, $3, NULL, $4, false) RETURNING *`,
      [req.user.tenantId, nombre, mail, rol]
    );
    await logActivity(req, `Invitó a ${nombre} (${mail}) como ${rol}`, 'user', r.rows[0].id, db);
    return r.rows[0];
  });
  res.status(201).json({ ...publicUser(user), ...(await sendInvite(req, user)) });
}));

// POST /api/users/:id/resend-invite
router.post('/:id/resend-invite', limits.emailActions, ah(async (req, res) => {
  const user = await getTenantUser(req);
  if (user.password_hash) throw badRequest('Ese usuario ya activó su cuenta');
  res.json(await sendInvite(req, user));
}));

// POST /api/users/:id/access-link — enlace para que un usuario elija contraseña nueva
// (alternativa a "olvidé mi contraseña" cuando no hay email). Vence en 1 hora.
router.post('/:id/access-link', limits.tokenActions, ah(async (req, res) => {
  const user = await getTenantUser(req);
  if (user.id === req.user.id) throw badRequest('Para cambiar tu propia contraseña usá Mi cuenta');
  if (!user.password_hash) return res.json(await sendInvite(req, user));
  if (!user.activo) throw badRequest('El usuario está desactivado: activalo primero');
  const token = await sec.createAuthToken(user.id, 'reset_password');
  await logActivity(req, `Generó un enlace de acceso para ${user.nombre}`, 'user', user.id);
  res.json({ emailSent: false, link: email.link('/restablecer-contrasena', token) });
}));

// PUT /api/users/:id — { rol?, activo? }
router.put('/:id', ah(async (req, res) => {
  const user = await getTenantUser(req);
  if (user.id === req.user.id) throw badRequest('No podés cambiar tu propio rol ni desactivarte');
  const rol = oneOf(req.body.rol, ROLES, { field: 'rol', fallback: user.rol });
  const activo = typeof req.body.activo === 'boolean' ? req.body.activo : user.activo;

  const losesAdmin = user.rol === 'admin' && user.activo && (rol !== 'admin' || !activo);
  if (losesAdmin && (await activeAdminsExcept(req.user.tenantId, user.id)) === 0) {
    throw badRequest('Tiene que quedar al menos un administrador activo');
  }
  // Desactivar o cambiar el rol cierra sus sesiones abiertas
  const bump = activo !== user.activo || rol !== user.rol ? 1 : 0;
  const r = await pool.query(
    `UPDATE users SET rol = $1, activo = $2, token_version = token_version + $3, updated_at = NOW()
     WHERE id = $4 RETURNING *`,
    [rol, activo, bump, user.id]
  );
  const cambios = [];
  if (rol !== user.rol) cambios.push(`rol a ${rol}`);
  if (activo !== user.activo) cambios.push(activo ? 'lo activó' : 'lo desactivó');
  if (cambios.length) await logActivity(req, `Usuario ${user.nombre}: ${cambios.join(', ')}`, 'user', user.id);
  res.json(publicUser(r.rows[0]));
}));

// DELETE /api/users/:id — elimina al usuario (el historial de actividad conserva su nombre)
router.delete('/:id', ah(async (req, res) => {
  const user = await getTenantUser(req);
  if (user.id === req.user.id) throw badRequest('No podés eliminar tu propio usuario');
  if (user.rol === 'admin' && (await activeAdminsExcept(req.user.tenantId, user.id)) === 0) {
    throw badRequest('Tiene que quedar al menos un administrador activo');
  }
  await withTransaction(async db => {
    await db.query('UPDATE activity_log SET user_id = NULL WHERE user_id = $1', [user.id]);
    await db.query('DELETE FROM users WHERE id = $1', [user.id]);
    await logActivity(req, `Eliminó al usuario ${user.nombre} (${user.email})`, 'user', null, db);
  });
  res.json({ success: true });
}));

module.exports = router;
