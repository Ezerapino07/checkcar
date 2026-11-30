// ============================================================
// Utilidades de seguridad: tokens de un solo uso, política de
// contraseñas y validación de emails reales.
// ============================================================
const crypto = require('crypto');
const dns = require('dns').promises;
const { pool } = require('../database');
const { config } = require('../config');

const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');

// ── Tokens de un solo uso (verificación, recuperación, invitación) ──
const TOKEN_TTL = {
  verify_email: 48 * 3600,
  reset_password: 3600,
  invite: 7 * 24 * 3600,
};

// Crea un token, invalida los anteriores del mismo tipo y devuelve el valor en claro
// (solo viaja en el email; en la base se guarda el hash).
async function createAuthToken(userId, type, db = pool) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query(
    `UPDATE auth_tokens SET used_at = NOW() WHERE user_id = $1 AND type = $2 AND used_at IS NULL`,
    [userId, type]
  );
  await db.query(
    `INSERT INTO auth_tokens (user_id, type, token_hash, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4 || ' seconds')::interval)`,
    [userId, type, sha256(token), String(TOKEN_TTL[type])]
  );
  return token;
}

// Consume un token: lo marca usado de forma atómica y devuelve el user_id, o null si no es válido
async function consumeAuthToken(token, type, db = pool) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const r = await db.query(
    `UPDATE auth_tokens SET used_at = NOW()
     WHERE token_hash = $1 AND type = $2 AND used_at IS NULL AND expires_at > NOW()
     RETURNING user_id`,
    [sha256(token), type]
  );
  return r.rows[0]?.user_id || null;
}

// Verifica sin consumir (para mostrar el formulario de "elegí tu contraseña")
async function peekAuthToken(token, type) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const r = await pool.query(
    `SELECT t.user_id, u.email, u.nombre FROM auth_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.type = $2 AND t.used_at IS NULL AND t.expires_at > NOW()`,
    [sha256(token), type]
  );
  return r.rows[0] || null;
}

// ── Emails ──
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

// Dominios de email descartables más comunes
const DISPOSABLE = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', '10minutemail.com', 'tempmail.com', 'temp-mail.org',
  'yopmail.com', 'trashmail.com', 'getnada.com', 'sharklasers.com', 'dispostable.com', 'maildrop.cc',
  'throwawaymail.com', 'fakeinbox.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com', 'tempail.com',
  'mailnesia.com', 'mytemp.email', 'tempr.email', 'discard.email', 'spamgourmet.com', 'moakt.com', 'tmail.ws',
]);

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

async function domainAcceptsMail(domain) {
  const withTimeout = p => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
  try {
    const mx = await withTimeout(dns.resolveMx(domain));
    if (mx && mx.length) return true;
  } catch (err) {
    if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
      // Sin MX: algunos dominios reciben correo en su registro A
      try { return (await withTimeout(dns.resolve4(domain))).length > 0; } catch { return false; }
    }
    return true; // Error de red/DNS: no bloquear al usuario por un problema nuestro
  }
  return false;
}

// Devuelve un mensaje de error o null si el email es válido
async function validateEmail(rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return 'Ingresá un email válido';
  const domain = email.split('@')[1];
  if (DISPOSABLE.has(domain)) return 'No se permiten emails temporales o descartables';
  if (config.checkEmailDomain && !(await domainAcceptsMail(domain))) {
    return `El dominio "${domain}" no recibe emails. Revisá que esté bien escrito`;
  }
  return null;
}

// ── Contraseñas ──
const COMMON = new Set(['password', 'contraseña', 'contrasena', '12345678', '123456789', '1234567890', 'qwerty123',
  'password1', 'abc12345', 'checkcar', 'checkcar1', 'admin123', 'iloveyou', '11111111', 'asdf1234', 'qwertyuiop']);

async function isPwned(password) {
  if (!config.checkPwnedPasswords) return false;
  // k-anonimato: solo se envían los primeros 5 caracteres del hash SHA-1, nunca la contraseña
  const hash = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const suffix = hash.slice(5);
    return (await res.text()).split('\n').some(line => {
      const [s, count] = line.trim().split(':');
      return s === suffix && parseInt(count, 10) > 0;
    });
  } catch {
    return false; // Si el servicio no responde, no bloqueamos el registro
  }
}

// Devuelve un mensaje de error o null si la contraseña es aceptable
async function validatePassword(password, { email, nombre } = {}) {
  if (typeof password !== 'string') return 'Ingresá una contraseña';
  if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
  if (password.length > 128) return 'La contraseña no puede superar los 128 caracteres';
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) return 'La contraseña debe combinar letras y números';
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return 'Esa contraseña es demasiado común';
  const local = (email || '').split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return 'La contraseña no puede contener tu email';
  const first = (nombre || '').split(' ')[0].toLowerCase();
  if (first.length >= 4 && lower.includes(first)) return 'La contraseña no puede contener tu nombre';
  if (await isPwned(password)) {
    return 'Esa contraseña apareció en filtraciones de datos públicas. Elegí otra';
  }
  return null;
}

module.exports = {
  sha256,
  createAuthToken,
  consumeAuthToken,
  peekAuthToken,
  normalizeEmail,
  validateEmail,
  validatePassword,
};
