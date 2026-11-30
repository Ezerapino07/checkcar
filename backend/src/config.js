// ============================================================
// Configuración central. Valida el entorno al arrancar para que un
// deploy mal configurado falle de inmediato en lugar de quedar inseguro.
// ============================================================
require('dotenv').config();

const env = process.env;
const isProd = env.NODE_ENV === 'production';

const frontendUrls = (env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map(s => s.trim().replace(/\/$/, ''))
  .filter(Boolean);

const config = {
  isProd,
  port: parseInt(env.PORT || '3001', 10),
  databaseUrl: env.DATABASE_URL,
  jwtSecret: env.JWT_SECRET,
  jwtExpires: env.JWT_EXPIRES || '7d',
  frontendUrls,
  // URL pública del frontend: se usa en los links de los emails y al volver de MercadoLibre
  appUrl: (env.APP_URL || frontendUrls[0]).replace(/\/$/, ''),
  appName: env.APP_NAME || 'CheckCar',
  email: {
    from: env.EMAIL_FROM || 'CheckCar <no-reply@checkcar.local>',
    replyTo: env.EMAIL_REPLY_TO || null,
    resendApiKey: env.RESEND_API_KEY || null,
    smtp: env.SMTP_HOST
      ? {
          host: env.SMTP_HOST,
          port: parseInt(env.SMTP_PORT || '587', 10),
          secure: env.SMTP_SECURE === 'true',
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        }
      : null,
    get enabled() { return !!(env.RESEND_API_KEY || env.SMTP_HOST); },
  },
  // Hay forma de entregar emails: un proveedor real, o la consola en desarrollo.
  // En producción sin proveedor el sistema funciona en "modo sin email" (ver routes/auth.js).
  get emailEnabled() { return !!(this.email.resendApiKey || this.email.smtp) || !isProd; },
  // Verificar contraseñas contra filtraciones conocidas (Have I Been Pwned, k-anonimato)
  checkPwnedPasswords: env.CHECK_PWNED_PASSWORDS !== 'false',
  // Verificar que el dominio del email tenga servidor de correo (registro MX)
  checkEmailDomain: env.CHECK_EMAIL_DOMAIN !== 'false',
};

function validateConfig() {
  const errors = [];
  if (!config.databaseUrl) errors.push('DATABASE_URL es obligatoria');
  if (!config.jwtSecret) {
    if (isProd) errors.push('JWT_SECRET es obligatoria en producción');
    else config.jwtSecret = 'dev-only-secret-no-usar-en-produccion-0123456789';
  } else if (isProd && config.jwtSecret.length < 32) {
    errors.push('JWT_SECRET debe tener al menos 32 caracteres');
  }
  if (isProd && !config.email.enabled) {
    console.warn('⚠️  Sin proveedor de email (RESEND_API_KEY o SMTP_HOST): las cuentas nuevas se activan sin confirmar el email '
      + 'y las invitaciones/recuperaciones se hacen con enlaces que genera el administrador.');
  }
  if (errors.length) {
    console.error('❌ Configuración inválida:\n - ' + errors.join('\n - '));
    process.exit(1);
  }
}

module.exports = { config, validateConfig };
