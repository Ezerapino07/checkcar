// ============================================================
// MercadoLibre — OAuth por concesionario, búsqueda de precios y publicación
// Docs: https://developers.mercadolibre.com.ar
// ============================================================
const jwt = require('jsonwebtoken');
const { pool } = require('../database');
const { config } = require('../config');

const ML_API = process.env.ML_API_BASE || 'https://api.mercadolibre.com'; // override solo para pruebas
const ML_AUTH = 'https://auth.mercadolibre.com.ar/authorization';
const CATEGORY_AUTOS = 'MLA1744';

const ML_CLIENT_ID = process.env.ML_CLIENT_ID;
const ML_CLIENT_SECRET = process.env.ML_CLIENT_SECRET;
const ML_REDIRECT_URI = process.env.ML_REDIRECT_URI;

class MLError extends Error {
  constructor(message, status = 502, detail = null) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

function isConfigured() {
  return Boolean(ML_CLIENT_ID && ML_CLIENT_SECRET && ML_REDIRECT_URI);
}

function assertConfigured() {
  if (!isConfigured()) {
    throw new MLError(
      'La integración con MercadoLibre no está configurada en el servidor (faltan ML_CLIENT_ID, ML_CLIENT_SECRET o ML_REDIRECT_URI).',
      503
    );
  }
}

// ── OAuth ─────────────────────────────────────────────────────
function getAuthUrl(tenantId, userId) {
  assertConfigured();
  // El state viaja firmado: el callback sabe a qué concesionario pertenece y que nadie lo falsificó
  const state = jwt.sign({ t: tenantId, u: userId, p: 'ml-oauth' }, config.jwtSecret, { expiresIn: '15m' });
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: ML_CLIENT_ID,
    redirect_uri: ML_REDIRECT_URI,
    state,
  });
  return `${ML_AUTH}?${params}`;
}

function verifyState(state) {
  const decoded = jwt.verify(state, config.jwtSecret);
  if (decoded.p !== 'ml-oauth') throw new Error('state inválido');
  return { tenantId: decoded.t, userId: decoded.u };
}

async function tokenRequest(body) {
  const res = await fetch(`${ML_API}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: ML_CLIENT_ID, client_secret: ML_CLIENT_SECRET, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new MLError(data.message || data.error || `Error OAuth ML (${res.status})`, 502, data);
  return data;
}

async function saveTokens(tenantId, tok, extra = {}) {
  const expiresAt = new Date(Date.now() + (tok.expires_in - 120) * 1000);
  await pool.query(
    `INSERT INTO ml_accounts (tenant_id, ml_user_id, nickname, access_token, refresh_token, expires_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (tenant_id) DO UPDATE SET
       ml_user_id = EXCLUDED.ml_user_id,
       nickname = COALESCE(EXCLUDED.nickname, ml_accounts.nickname),
       access_token = EXCLUDED.access_token,
       refresh_token = COALESCE(EXCLUDED.refresh_token, ml_accounts.refresh_token),
       expires_at = EXCLUDED.expires_at,
       updated_at = NOW()`,
    [tenantId, String(tok.user_id), extra.nickname || null, tok.access_token, tok.refresh_token || null, expiresAt]
  );
}

async function exchangeCode(tenantId, code) {
  assertConfigured();
  const tok = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: ML_REDIRECT_URI });
  let nickname = null;
  try {
    const me = await fetch(`${ML_API}/users/me`, { headers: { Authorization: `Bearer ${tok.access_token}` } });
    if (me.ok) nickname = (await me.json()).nickname;
  } catch { /* opcional */ }
  await saveTokens(tenantId, tok, { nickname });
  return { nickname };
}

async function getAccount(tenantId) {
  const r = await pool.query('SELECT * FROM ml_accounts WHERE tenant_id = $1', [tenantId]);
  return r.rows[0] || null;
}

// Devuelve un access token válido, refrescándolo si venció (duran 6 h)
async function getAccessToken(tenantId) {
  assertConfigured();
  const acc = await getAccount(tenantId);
  if (!acc) throw new MLError('Conectá la cuenta de MercadoLibre del concesionario para usar esta función.', 409);
  if (new Date(acc.expires_at) > new Date()) return acc.access_token;
  try {
    const tok = await tokenRequest({ grant_type: 'refresh_token', refresh_token: acc.refresh_token });
    await saveTokens(tenantId, tok);
    return tok.access_token;
  } catch (err) {
    // Refresh token revocado o vencido: hay que volver a conectar
    await pool.query('DELETE FROM ml_accounts WHERE tenant_id = $1', [tenantId]);
    throw new MLError('La conexión con MercadoLibre venció. Volvé a conectar la cuenta.', 409, err.detail);
  }
}

async function disconnect(tenantId) {
  await pool.query('DELETE FROM ml_accounts WHERE tenant_id = $1', [tenantId]);
}

// ── Llamadas genéricas ────────────────────────────────────────
async function mlFetch(tenantId, path, options = {}) {
  const token = await getAccessToken(tenantId);
  const res = await fetch(`${ML_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    const causes = Array.isArray(data.cause) ? data.cause.map(c => c.message || c.code).filter(Boolean) : [];
    const msg = [data.message || data.error || `MercadoLibre respondió ${res.status}`, ...causes].join(' · ');
    throw new MLError(msg, res.status === 401 || res.status === 403 ? 502 : res.status >= 500 ? 502 : 400, data);
  }
  return data;
}

// ── Cotizador: precios de mercado ─────────────────────────────
function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

function trimOutliers(prices) {
  if (prices.length < 6) return prices;
  const s = [...prices].sort((a, b) => a - b);
  const q1 = s[Math.floor(s.length * 0.25)];
  const q3 = s[Math.floor(s.length * 0.75)];
  const iqr = q3 - q1;
  return s.filter(p => p >= q1 - 1.5 * iqr && p <= q3 + 1.5 * iqr);
}

async function searchMarketPrices(tenantId, { marca, modelo, anio, version }) {
  const q = [marca, modelo, version, anio].filter(Boolean).join(' ');
  const params = new URLSearchParams({ q, category: CATEGORY_AUTOS, limit: '50' });
  const data = await mlFetch(tenantId, `/sites/MLA/search?${params}`);
  const results = (data.results || []).filter(r => {
    if (!anio) return true;
    const y = (r.attributes || []).find(a => a.id === 'VEHICLE_YEAR');
    return !y || String(y.value_name) === String(anio);
  });

  const byCurrency = {};
  for (const r of results) {
    if (!r.price || !r.currency_id) continue;
    (byCurrency[r.currency_id] ||= []).push(r);
  }

  const resumen = {};
  for (const [cur, items] of Object.entries(byCurrency)) {
    const prices = trimOutliers(items.map(i => i.price));
    if (!prices.length) continue;
    const med = median(prices);
    resumen[cur] = {
      cantidad: prices.length,
      mediana: med,
      min: Math.min(...prices),
      max: Math.max(...prices),
      muestra: items
        .filter(i => prices.includes(i.price))
        .sort((a, b) => Math.abs(a.price - med) - Math.abs(b.price - med))
        .slice(0, 6)
        .map(i => {
          const km = (i.attributes || []).find(a => a.id === 'KILOMETERS');
          return { titulo: i.title, precio: i.price, moneda: cur, km: km?.value_name || null, link: i.permalink };
        }),
    };
  }

  return { busqueda: q, total: results.length, monedas: resumen };
}

// ── Publicación ───────────────────────────────────────────────
const FUEL_MAP = {
  'Nafta': 'Nafta', 'Diésel': 'Diésel', 'Diesel': 'Diésel', 'GNC': 'GNC', 'Nafta/GNC': 'Nafta/GNC',
  'Híbrido': 'Híbrido', 'Eléctrico': 'Eléctrico', 'Híbrido/Nafta': 'Híbrido/Nafta', 'Mild Hybrid': 'Mild Hybrid',
};
const TRANS_MAP = { 'Manual': 'Manual', 'Automática': 'Automática', 'CVT': 'Automática CVT', 'Secuencial': 'Automática secuencial' };

async function listingTypes(tenantId) {
  const acc = await getAccount(tenantId);
  if (!acc) throw new MLError('Cuenta de MercadoLibre no conectada', 409);
  return mlFetch(tenantId, `/users/${acc.ml_user_id}/available_listing_types?category_id=${CATEGORY_AUTOS}`);
}

// Las fotos se guardan como data URLs (base64). ML necesita subirlas como archivo.
async function uploadPicture(tenantId, photo) {
  if (/^https?:\/\//.test(photo)) return { source: photo };
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(photo);
  if (!m) return null;
  const blob = new Blob([Buffer.from(m[2], 'base64')], { type: m[1] });
  const form = new FormData();
  form.append('file', blob, `foto.${m[1].split('/')[1] || 'jpg'}`);
  const pic = await mlFetch(tenantId, '/pictures/items/upload', { method: 'POST', body: form });
  return { id: pic.id };
}

async function buildItem(tenantId, vehicle, fotos, { listingType, currency, price }) {
  const faltan = [];
  if (!vehicle.marca) faltan.push('marca');
  if (!vehicle.modelo) faltan.push('modelo');
  if (!vehicle.anio) faltan.push('año');
  if (!vehicle.version) faltan.push('versión');
  if (vehicle.kilometros === null || vehicle.kilometros === undefined) faltan.push('kilómetros');
  if (!vehicle.combustible) faltan.push('combustible');
  if (!vehicle.puertas) faltan.push('puertas');
  if (!price) faltan.push('precio de venta');
  if (!fotos.length) faltan.push('al menos una foto');
  if (faltan.length) throw new MLError(`Para publicar en MercadoLibre completá: ${faltan.join(', ')}.`, 400);

  const pictures = [];
  for (const f of fotos.slice(0, 12)) {
    const p = await uploadPicture(tenantId, f);
    if (p) pictures.push(p);
  }

  const attributes = [
    { id: 'BRAND', value_name: vehicle.marca },
    { id: 'MODEL', value_name: vehicle.modelo },
    { id: 'VEHICLE_YEAR', value_name: String(vehicle.anio) },
    { id: 'TRIM', value_name: vehicle.version },
    { id: 'KILOMETERS', value_name: `${vehicle.kilometros} km` },
    { id: 'FUEL_TYPE', value_name: FUEL_MAP[vehicle.combustible] || vehicle.combustible },
    { id: 'DOORS', value_name: String(vehicle.puertas) },
  ];
  if (TRANS_MAP[vehicle.transmision]) attributes.push({ id: 'TRANSMISSION', value_name: TRANS_MAP[vehicle.transmision] });
  if (vehicle.motor) attributes.push({ id: 'ENGINE', value_name: vehicle.motor });

  const title = (vehicle.titulo || `${vehicle.marca} ${vehicle.modelo} ${vehicle.version} ${vehicle.anio}`).slice(0, 60);

  return {
    title,
    category_id: CATEGORY_AUTOS,
    price: Number(price),
    currency_id: currency || 'ARS',
    available_quantity: 1,
    buying_mode: 'classified',
    listing_type_id: listingType,
    condition: vehicle.condicion === '0km' ? 'new' : 'used',
    pictures,
    attributes,
  };
}

async function publishVehicle(tenantId, vehicle, fotos, opts) {
  const item = await buildItem(tenantId, vehicle, fotos, opts);
  const created = await mlFetch(tenantId, '/items', { method: 'POST', body: JSON.stringify(item) });
  if (vehicle.descripcion) {
    try {
      await mlFetch(tenantId, `/items/${created.id}/description`, {
        method: 'POST',
        body: JSON.stringify({ plain_text: vehicle.descripcion }),
      });
    } catch (err) {
      console.warn('ML: no se pudo cargar la descripción', created.id, err.message);
    }
  }
  return created;
}

async function updateItem(tenantId, itemId, changes) {
  return mlFetch(tenantId, `/items/${itemId}`, { method: 'PUT', body: JSON.stringify(changes) });
}

module.exports = {
  MLError,
  isConfigured,
  getAuthUrl,
  verifyState,
  exchangeCode,
  getAccount,
  disconnect,
  searchMarketPrices,
  listingTypes,
  publishVehicle,
  updateItem,
};
