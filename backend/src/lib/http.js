// ============================================================
// Helpers HTTP: errores con status, wrapper async y validación
// ============================================================
const { pool } = require('../database');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

const badRequest = msg => new HttpError(400, msg);
const notFound = msg => new HttpError(404, msg);

// Envuelve un handler async para que cualquier error llegue al manejador global
const ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ── Coerción y validación de campos ──
function str(v, { max = 255, required = false, field = 'campo' } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw badRequest(`El campo "${field}" es obligatorio`);
    return null;
  }
  if (typeof v !== 'string' && typeof v !== 'number') throw badRequest(`"${field}" no es válido`);
  const s = String(v).trim();
  if (!s) {
    if (required) throw badRequest(`El campo "${field}" es obligatorio`);
    return null;
  }
  if (s.length > max) throw badRequest(`"${field}" no puede superar ${max} caracteres`);
  return s;
}

function num(v, { min = -Infinity, max = Infinity, int = false, field = 'campo' } = {}) {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n)) throw badRequest(`"${field}" debe ser un número`);
  if (int && !Number.isInteger(n)) throw badRequest(`"${field}" debe ser un número entero`);
  if (n < min || n > max) throw badRequest(`"${field}" está fuera de rango`);
  return n;
}

function oneOf(v, options, { field = 'campo', fallback = null } = {}) {
  if (v === undefined || v === null || v === '') return fallback;
  if (!options.includes(v)) throw badRequest(`"${field}" no es válido`);
  return v;
}

function date(v, { field = 'fecha' } = {}) {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw badRequest(`"${field}" no es una fecha válida`);
  return s;
}

function id(v, field = 'id') {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0 || n > 2147483647) throw notFound(`${field} inválido`);
  return n;
}

const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
// Imágenes: solo data URLs PNG/JPEG/WEBP (nunca SVG, que puede contener scripts) o URLs https
function image(v, { maxBytes = 3 * 1024 * 1024, field = 'imagen' } = {}) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') throw badRequest(`"${field}" no es válida`);
  if (/^https:\/\/[^\s"'<>]+$/.test(v) && v.length < 2048) return v;
  if (!IMAGE_DATA_URL.test(v)) throw badRequest(`"${field}" debe ser una imagen PNG, JPG o WEBP`);
  if (v.length * 0.75 > maxBytes) throw badRequest(`"${field}" es demasiado pesada (máx. ${Math.round(maxBytes / 1024 / 1024 * 10) / 10} MB)`);
  return v;
}

async function logActivity(req, action, entityType = null, entityId = null, db = pool) {
  await db.query(
    `INSERT INTO activity_log (tenant_id, user_id, user_name, action, entity_type, entity_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [req.user.tenantId, req.user.id, req.user.nombre, String(action).slice(0, 1000), entityType, entityId]
  );
}

module.exports = { HttpError, badRequest, notFound, ah, str, num, oneOf, date, id, image, logActivity };
