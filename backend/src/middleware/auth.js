const jwt = require('jsonwebtoken');
const { pool } = require('../database');
const { config } = require('../config');

// El token lleva la "versión" del usuario: al cambiar la contraseña o cerrar
// todas las sesiones se incrementa y los tokens viejos dejan de servir.
function generateToken(user) {
  return jwt.sign(
    { sub: String(user.id), tid: user.tenant_id, tv: user.token_version || 0 },
    config.jwtSecret,
    { expiresIn: config.jwtExpires, algorithm: 'HS256' }
  );
}

// ============================================================
// Verifica el JWT y carga el usuario desde la base en cada request.
// Así un usuario desactivado, un cambio de rol o un concesionario
// suspendido tienen efecto inmediato. tenantId sale SIEMPRE de la base.
// ============================================================
async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Iniciá sesión para continuar' });

  let decoded;
  try {
    decoded = jwt.verify(header.slice(7), config.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Tu sesión venció, volvé a iniciar sesión' : 'Sesión inválida';
    return res.status(401).json({ error: msg });
  }

  try {
    const r = await pool.query(
      `SELECT u.id, u.tenant_id, u.nombre, u.email, u.rol, u.activo, u.email_verified, u.token_version,
              t.activo AS tenant_activo
       FROM users u JOIN tenants t ON t.id = u.tenant_id
       WHERE u.id = $1`,
      [Number(decoded.sub)]
    );
    const u = r.rows[0];
    if (!u || !u.activo || !u.tenant_activo || !u.email_verified || u.token_version !== decoded.tv) {
      return res.status(401).json({ error: 'Tu sesión ya no es válida, volvé a iniciar sesión' });
    }
    req.user = { id: u.id, tenantId: u.tenant_id, email: u.email, rol: u.rol, nombre: u.nombre };
    next();
  } catch (err) {
    next(err);
  }
}

function adminOnly(req, res, next) {
  if (req.user?.rol !== 'admin') {
    return res.status(403).json({ error: 'Solo un administrador puede hacer esto' });
  }
  next();
}

module.exports = { generateToken, authMiddleware, adminOnly };
