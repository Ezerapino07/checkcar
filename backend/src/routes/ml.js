const express = require('express');
const { pool } = require('../database');
const { authMiddleware, adminOnly } = require('../middleware/auth');
const ml = require('../services/mercadolibre');

const router = express.Router();

const { config } = require('../config');
const appUrl = () => config.appUrl;

function sendMLError(res, err, fallback) {
  if (err instanceof ml.MLError) return res.status(err.status).json({ error: err.message });
  console.error(fallback, err);
  return res.status(500).json({ error: fallback });
}

async function logActivity(req, action, entityType, entityId) {
  await pool.query(
    `INSERT INTO activity_log (tenant_id, user_id, user_name, action, entity_type, entity_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [req.user.tenantId, req.user.id, req.user.nombre, action, entityType, entityId || null]
  );
}

// ============================================================
// GET /api/ml/callback — MercadoLibre redirige acá después de autorizar
// Es público (lo abre el navegador); el concesionario viaja en el state firmado.
// ============================================================
router.get('/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const back = new URL('/configuracion', appUrl());
  back.searchParams.set('tab', 'integraciones');
  try {
    if (error) throw new Error(String(error));
    if (!code || !state) throw new Error('Faltan parámetros');
    const { tenantId } = ml.verifyState(String(state));
    const { nickname } = await ml.exchangeCode(tenantId, String(code));
    back.searchParams.set('ml', 'conectado');
    if (nickname) back.searchParams.set('ml_user', nickname);
  } catch (err) {
    console.error('ML callback:', err.message);
    back.searchParams.set('ml', 'error');
  }
  res.redirect(back.toString());
});

router.use(authMiddleware);

// GET /api/ml/status — ¿está conectada la cuenta?
router.get('/status', async (req, res) => {
  try {
    const acc = await ml.getAccount(req.user.tenantId);
    res.json({
      configurado: ml.isConfigured(),
      conectado: Boolean(acc),
      nickname: acc?.nickname || null,
    });
  } catch (err) {
    sendMLError(res, err, 'Error consultando MercadoLibre');
  }
});

// GET /api/ml/auth-url — URL para iniciar la conexión (solo admin)
router.get('/auth-url', adminOnly, (req, res) => {
  try {
    res.json({ url: ml.getAuthUrl(req.user.tenantId, req.user.id) });
  } catch (err) {
    sendMLError(res, err, 'Error generando URL de MercadoLibre');
  }
});

// DELETE /api/ml/connection — Desconectar la cuenta (solo admin)
router.delete('/connection', adminOnly, async (req, res) => {
  try {
    await ml.disconnect(req.user.tenantId);
    await logActivity(req, 'Desconectó la cuenta de MercadoLibre', 'ml');
    res.json({ success: true });
  } catch (err) {
    sendMLError(res, err, 'Error desconectando MercadoLibre');
  }
});

// GET /api/ml/cotizar?marca=&modelo=&anio=&version= — precios de mercado reales
router.get('/cotizar', async (req, res) => {
  const { marca, modelo, anio, version } = req.query;
  if (!marca || !modelo) return res.status(400).json({ error: 'Se requieren marca y modelo' });
  try {
    res.json(await ml.searchMarketPrices(req.user.tenantId, { marca, modelo, anio, version }));
  } catch (err) {
    sendMLError(res, err, 'Error buscando precios en MercadoLibre');
  }
});

// GET /api/ml/listing-types — tipos de publicación disponibles para autos en la cuenta
router.get('/listing-types', async (req, res) => {
  try {
    res.json(await ml.listingTypes(req.user.tenantId));
  } catch (err) {
    sendMLError(res, err, 'Error obteniendo tipos de publicación');
  }
});

// GET /api/ml/publications/:vehicleId — publicaciones ML de un vehículo
router.get('/publications/:vehicleId', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT * FROM publications WHERE tenant_id = $1 AND vehicle_id = $2 AND plataforma = 'mercadolibre'
       ORDER BY created_at DESC`,
      [req.user.tenantId, req.params.vehicleId]
    );
    res.json(r.rows);
  } catch (err) {
    sendMLError(res, err, 'Error obteniendo publicaciones');
  }
});

// POST /api/ml/publish/:vehicleId — Publicar el auto en MercadoLibre
// body: { listing_type_id, currency_id?, price? }
router.post('/publish/:vehicleId', async (req, res) => {
  const tenantId = req.user.tenantId;
  const { listing_type_id, currency_id, price } = req.body || {};
  if (!listing_type_id) return res.status(400).json({ error: 'Elegí el tipo de publicación' });

  try {
    const vr = await pool.query('SELECT * FROM vehicles WHERE id = $1 AND tenant_id = $2', [req.params.vehicleId, tenantId]);
    const vehicle = vr.rows[0];
    if (!vehicle) return res.status(404).json({ error: 'Vehículo no encontrado' });
    if (vehicle.vendido) return res.status(400).json({ error: 'El vehículo ya está vendido' });

    const active = await pool.query(
      `SELECT id FROM publications WHERE tenant_id = $1 AND vehicle_id = $2 AND plataforma = 'mercadolibre'
       AND estado IN ('activa','pausada')`,
      [tenantId, vehicle.id]
    );
    if (active.rows.length) return res.status(400).json({ error: 'Este vehículo ya tiene una publicación en MercadoLibre' });

    const fotos = (await pool.query(
      'SELECT url FROM vehicle_photos WHERE vehicle_id = $1 ORDER BY orden', [vehicle.id]
    )).rows.map(r => r.url);

    const item = await ml.publishVehicle(tenantId, vehicle, fotos, {
      listingType: listing_type_id,
      currency: currency_id || 'ARS',
      price: price || vehicle.precio_venta,
    });

    const pub = await pool.query(
      `INSERT INTO publications (tenant_id, vehicle_id, plataforma, external_id, permalink, moneda, estado, fecha)
       VALUES ($1, $2, 'mercadolibre', $3, $4, $5, 'activa', NOW()) RETURNING *`,
      [tenantId, vehicle.id, item.id, item.permalink || null, item.currency_id || currency_id || 'ARS']
    );
    await logActivity(req, `Publicó "${vehicle.titulo || vehicle.marca + ' ' + vehicle.modelo}" en MercadoLibre (${item.id})`, 'publication', pub.rows[0].id);
    res.status(201).json(pub.rows[0]);
  } catch (err) {
    sendMLError(res, err, 'Error publicando en MercadoLibre');
  }
});

// POST /api/ml/publications/:id/status — { status: 'paused' | 'active' | 'closed' }
router.post('/publications/:id/status', async (req, res) => {
  const { status } = req.body || {};
  const map = { paused: 'pausada', active: 'activa', closed: 'cerrada' };
  if (!map[status]) return res.status(400).json({ error: 'Estado inválido' });
  try {
    const r = await pool.query(
      `SELECT * FROM publications WHERE id = $1 AND tenant_id = $2 AND plataforma = 'mercadolibre'`,
      [req.params.id, req.user.tenantId]
    );
    const pub = r.rows[0];
    if (!pub) return res.status(404).json({ error: 'Publicación no encontrada' });
    await ml.updateItem(req.user.tenantId, pub.external_id, { status });
    await pool.query('UPDATE publications SET estado = $1 WHERE id = $2', [map[status], pub.id]);
    await logActivity(req, `Cambió la publicación ${pub.external_id} de MercadoLibre a "${map[status]}"`, 'publication', pub.id);
    res.json({ success: true, estado: map[status] });
  } catch (err) {
    sendMLError(res, err, 'Error actualizando la publicación');
  }
});

// ============================================================
// Sincronización automática: la llama vehicles.js después de editar un auto.
// Si se vendió, cierra la publicación; si cambió el precio, lo actualiza.
// Nunca lanza: un fallo en ML no debe impedir guardar el vehículo.
// ============================================================
async function syncVehicle(tenantId, vehicleId) {
  try {
    const pubs = await pool.query(
      `SELECT * FROM publications WHERE tenant_id = $1 AND vehicle_id = $2
       AND plataforma = 'mercadolibre' AND estado IN ('activa','pausada')`,
      [tenantId, vehicleId]
    );
    if (!pubs.rows.length) return;
    const v = (await pool.query('SELECT vendido, precio_venta FROM vehicles WHERE id = $1', [vehicleId])).rows[0];
    if (!v) return;
    for (const pub of pubs.rows) {
      if (v.vendido) {
        await ml.updateItem(tenantId, pub.external_id, { status: 'closed' });
        await pool.query("UPDATE publications SET estado = 'cerrada' WHERE id = $1", [pub.id]);
      } else if (v.precio_venta && (pub.moneda || 'ARS') === 'ARS') {
        // Solo sincronizamos precio si la publicación está en pesos (el precio interno es en ARS)
        await ml.updateItem(tenantId, pub.external_id, { price: Number(v.precio_venta) });
      }
    }
  } catch (err) {
    console.error(`ML sync vehículo ${vehicleId}:`, err.message);
  }
}

module.exports = router;
module.exports.syncVehicle = syncVehicle;
