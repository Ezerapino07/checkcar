const { config, validateConfig } = require('./config');
validateConfig();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { pool, initDB } = require('./database');
const limits = require('./middleware/rateLimits');

const app = express();

// Render/Railway/Vercel ponen un proxy adelante: necesario para la IP real (rate limit, logs)
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ── Seguridad ────────────────────────────────────────────────
// La API solo devuelve JSON: política de contenido mínima
app.use(helmet({
  contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(cors({
  origin(origin, cb) {
    // Sin Origin: curl, health checks, redirect de MercadoLibre al callback
    if (!origin || config.frontendUrls.includes(origin.replace(/\/$/, ''))) return cb(null, true);
    return cb(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
}));

// ── Cuerpos: límite chico por defecto, más grande solo donde viajan imágenes ──
const bigJson = express.json({ limit: '30mb' });
const docJson = express.json({ limit: '15mb' });
const smallJson = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (req.path.startsWith('/api/vehicles')) return bigJson(req, res, next);
  if (req.path.startsWith('/api/ai/extract-document') || req.path.startsWith('/api/tenant/logo')) return docJson(req, res, next);
  return smallJson(req, res, next);
});

// Log de requests (sin query string para no registrar tokens)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const path = req.originalUrl.split('?')[0];
    if (path === '/api/health') return;
    console.log(`${req.method} ${path} ${res.statusCode} ${Date.now() - start}ms`);
  });
  next();
});

app.use('/api', limits.api);

// ── Rutas ────────────────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/tenant', require('./routes/tenant'));
app.use('/api/vehicles', require('./routes/vehicles'));
app.use('/api/clients', require('./routes/clients'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/activity', require('./routes/activity'));
app.use('/api/ml', require('./routes/ml'));
app.use('/api/ai', require('./routes/ai'));

// Health check con verificación de base de datos
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'error', db: 'unavailable' });
  }
});

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// ── Manejo de errores: nunca exponer detalles internos ──
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El contenido es demasiado grande (revisá el tamaño de las fotos)' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'El formato de los datos no es válido' });
  if (err.expose && err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  if (err.code === '23505') return res.status(409).json({ error: 'Ese registro ya existe' });
  if (err.code === '23503') return res.status(409).json({ error: 'No se puede completar: hay datos relacionados' });
  console.error(`Error no manejado en ${req.method} ${req.path}:`, err);
  res.status(500).json({ error: 'Ocurrió un error inesperado. Probá de nuevo en unos segundos.' });
});

// ── Arranque y apagado prolijo ───────────────────────────────
async function start() {
  try {
    await initDB();
    const server = app.listen(config.port, () => {
      console.log(`🚗 ${config.appName} API escuchando en el puerto ${config.port} (${config.isProd ? 'producción' : 'desarrollo'})`);
    });
    const shutdown = signal => {
      console.log(`${signal} recibido: cerrando…`);
      server.close(() => pool.end().finally(() => process.exit(0)));
      setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    console.error('❌ Error al iniciar:', err);
    process.exit(1);
  }
}

process.on('unhandledRejection', err => console.error('Promesa rechazada sin manejar:', err));

if (require.main === module) start();

module.exports = app;
