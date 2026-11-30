// Límites de pedidos para frenar fuerza bruta y abuso.
// En memoria: suficiente para una instancia. Con varias instancias, usar un store compartido (Redis).
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const json = message => (req, res) => res.status(429).json({ error: message });

const make = (windowMs, limit, message, keyGenerator, extra = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: json(message),
    ...(keyGenerator ? { keyGenerator } : {}),
    ...extra,
  });

const emailKey = req => `${ipKeyGenerator(req.ip)}|${String(req.body?.email || '').trim().toLowerCase()}`;

module.exports = {
  // API general: holgado, solo para cortar abusos automatizados
  api: make(60 * 1000, 300, 'Demasiadas solicitudes. Esperá un momento.'),
  // Login: por IP + email (frena fuerza bruta sobre una cuenta) y por IP (frena barridos)
  loginPerAccount: make(15 * 60 * 1000, 8, 'Demasiados intentos fallidos. Esperá 15 minutos o restablecé tu contraseña.', emailKey, { skipSuccessfulRequests: true }),
  loginPerIp: make(15 * 60 * 1000, 40, 'Demasiados intentos desde esta conexión. Esperá unos minutos.'),
  register: make(60 * 60 * 1000, 6, 'Demasiados registros desde esta conexión. Probá más tarde.'),
  // Emails (recuperación, reenvío de verificación): evita usar el sistema para spamear
  emailActions: make(60 * 60 * 1000, 6, 'Demasiadas solicitudes de email. Probá en una hora.', emailKey),
  tokenActions: make(15 * 60 * 1000, 20, 'Demasiados intentos. Probá más tarde.'),
};
