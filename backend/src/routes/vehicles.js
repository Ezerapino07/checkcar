const express = require('express');
const { pool, withTransaction } = require('../database');
const { authMiddleware, adminOnly } = require('../middleware/auth');
const { ah, str, num, oneOf, date, id, image, badRequest, notFound, logActivity } = require('../lib/http');
const { syncVehicle } = require('./ml');

const router = express.Router();
router.use(authMiddleware);

const MAX_FOTOS = 20;
const ESTADOS = ['Disponible', 'Reservado', 'Vendido', 'En preparación'];
const ESTADOS_COMP = ['Excelente', 'Muy Bueno', 'Bueno', 'Regular', 'Malo'];
const year = new Date().getFullYear();
const vehicleTitle = v => v.titulo || [v.marca, v.modelo].filter(Boolean).join(' ') || 'vehículo';

// Valida y normaliza el cuerpo de un vehículo
function parseVehicle(b) {
  const v = {
    titulo: str(b.titulo, { max: 255, field: 'título' }),
    marca: str(b.marca, { max: 100, field: 'marca' }),
    modelo: str(b.modelo, { max: 100, field: 'modelo' }),
    anio: num(b.anio, { min: 1900, max: year + 2, int: true, field: 'año' }),
    motor: str(b.motor, { max: 100, field: 'motor' }),
    version: str(b.version, { max: 100, field: 'versión' }),
    transmision: str(b.transmision, { max: 50, field: 'transmisión' }) || 'Manual',
    condicion: oneOf(b.condicion, ['0km', 'Usado'], { field: 'condición', fallback: 'Usado' }),
    kilometros: num(b.kilometros, { min: 0, max: 5_000_000, int: true, field: 'kilómetros' }),
    combustible: str(b.combustible, { max: 50, field: 'combustible' }),
    puertas: num(b.puertas, { min: 1, max: 9, int: true, field: 'puertas' }),
    fecha_ingreso: date(b.fecha_ingreso, { field: 'fecha de ingreso' }),
    fecha_venta: date(b.fecha_venta, { field: 'fecha de venta' }),
    patente: str(b.patente, { max: 20, field: 'patente' })?.toUpperCase().replace(/\s|-/g, '') || null,
    chasis: str(b.chasis, { max: 100, field: 'chasis' }),
    nro_motor: str(b.nro_motor, { max: 100, field: 'número de motor' }),
    precio_compra: num(b.precio_compra, { min: 0, max: 1e13, field: 'precio de compra' }),
    precio_venta: num(b.precio_venta, { min: 0, max: 1e13, field: 'precio de venta' }),
    precio_minimo: num(b.precio_minimo, { min: 0, max: 1e13, field: 'precio mínimo' }),
    descripcion: str(b.descripcion, { max: 10000, field: 'descripción' }),
    anotaciones: str(b.anotaciones, { max: 10000, field: 'anotaciones' }),
    estado: oneOf(b.estado, ESTADOS, { field: 'estado', fallback: 'Disponible' }),
    procedencia: str(b.procedencia, { max: 100, field: 'procedencia' }),
    ubicacion: str(b.ubicacion, { max: 100, field: 'ubicación' }),
    estado_cubiertas: oneOf(b.estado_cubiertas, ESTADOS_COMP, { field: 'estado de cubiertas', fallback: 'Bueno' }),
    estado_pintura: oneOf(b.estado_pintura, ESTADOS_COMP, { field: 'estado de pintura', fallback: 'Bueno' }),
    estado_motor: oneOf(b.estado_motor, ESTADOS_COMP, { field: 'estado de motor', fallback: 'Bueno' }),
    estado_interior: oneOf(b.estado_interior, ESTADOS_COMP, { field: 'estado de interior', fallback: 'Bueno' }),
    vendedor: str(b.vendedor, { max: 255, field: 'vendedor' }),
    cliente_venta_id: b.cliente_venta_id ? id(b.cliente_venta_id, 'Cliente') : null,
    thumb: image(b.thumb, { maxBytes: 200 * 1024, field: 'miniatura' }),
  };
  if (!v.marca && !v.titulo) throw badRequest('Indicá al menos la marca o un título');
  v.vendido = v.estado === 'Vendido';
  if (v.vendido && !v.fecha_venta) v.fecha_venta = new Date().toISOString().slice(0, 10);
  if (!v.vendido) { v.fecha_venta = null; v.cliente_venta_id = null; }

  const fotos = Array.isArray(b.fotos) ? b.fotos : [];
  if (fotos.length > MAX_FOTOS) throw badRequest(`Máximo ${MAX_FOTOS} fotos por vehículo`);
  // Cada foto es { id } (ya guardada) o { url } / string (nueva)
  v.fotos = fotos.map((f, i) => {
    if (f && typeof f === 'object' && f.id) return { id: id(f.id, 'Foto') };
    return { url: image(typeof f === 'string' ? f : f?.url, { maxBytes: 3 * 1024 * 1024, field: `foto ${i + 1}` }) };
  });
  v.gastos = (Array.isArray(b.gastos) ? b.gastos : []).slice(0, 200)
    .map(g => ({ descripcion: str(g?.descripcion, { max: 255, field: 'gasto' }), monto: num(g?.monto, { min: -1e12, max: 1e12, field: 'monto del gasto' }) || 0 }))
    .filter(g => g.descripcion || g.monto);
  v.historial = (Array.isArray(b.historial) ? b.historial : []).slice(0, 500)
    .map(h => ({ fecha: date(h?.fecha), detalle: str(h?.detalle, { max: 2000, field: 'historial' }) }))
    .filter(h => h.detalle);
  return v;
}

const COLS = ['titulo', 'marca', 'modelo', 'anio', 'motor', 'version', 'transmision', 'condicion', 'kilometros',
  'combustible', 'puertas', 'fecha_ingreso', 'fecha_venta', 'patente', 'chasis', 'nro_motor', 'precio_compra',
  'precio_venta', 'precio_minimo', 'descripcion', 'anotaciones', 'estado', 'procedencia', 'ubicacion',
  'estado_cubiertas', 'estado_pintura', 'estado_motor', 'estado_interior', 'vendido', 'vendedor', 'cliente_venta_id'];

async function assertClientInTenant(db, tenantId, clientId) {
  if (!clientId) return;
  const r = await db.query('SELECT 1 FROM clients WHERE id = $1 AND tenant_id = $2', [clientId, tenantId]);
  if (!r.rows.length) throw badRequest('El cliente indicado no existe');
}

// Mantiene sincronizada la venta (tabla sales) con el cliente comprador del vehículo
async function syncSale(db, tenantId, vehicleId, v) {
  await db.query('DELETE FROM sales WHERE tenant_id = $1 AND vehicle_id = $2', [tenantId, vehicleId]);
  if (v.vendido && v.cliente_venta_id) {
    await db.query(
      `INSERT INTO sales (tenant_id, vehicle_id, client_id, precio_final, fecha) VALUES ($1, $2, $3, $4, $5)`,
      [tenantId, vehicleId, v.cliente_venta_id, v.precio_venta, v.fecha_venta]
    );
  }
}

async function saveChildren(db, vehicleId, v, isUpdate) {
  // Fotos: se conservan las existentes que vienen por id (en el orden recibido) y se agregan las nuevas
  const keepIds = v.fotos.filter(f => f.id).map(f => f.id);
  if (isUpdate) {
    await db.query('DELETE FROM vehicle_photos WHERE vehicle_id = $1 AND NOT (id = ANY($2::int[]))', [vehicleId, keepIds]);
  }
  for (let i = 0; i < v.fotos.length; i++) {
    const f = v.fotos[i];
    if (f.id) {
      await db.query('UPDATE vehicle_photos SET orden = $1 WHERE id = $2 AND vehicle_id = $3', [i, f.id, vehicleId]);
    } else {
      await db.query('INSERT INTO vehicle_photos (vehicle_id, url, orden) VALUES ($1, $2, $3)', [vehicleId, f.url, i]);
    }
  }
  await db.query('UPDATE vehicles SET thumb = $1 WHERE id = $2', [v.fotos.length ? v.thumb : null, vehicleId]);

  if (isUpdate) {
    await db.query('DELETE FROM vehicle_gastos WHERE vehicle_id = $1', [vehicleId]);
    await db.query('DELETE FROM vehicle_historial WHERE vehicle_id = $1', [vehicleId]);
  }
  for (const g of v.gastos) {
    await db.query('INSERT INTO vehicle_gastos (vehicle_id, descripcion, monto) VALUES ($1, $2, $3)', [vehicleId, g.descripcion, g.monto]);
  }
  for (const h of v.historial) {
    await db.query('INSERT INTO vehicle_historial (vehicle_id, fecha, detalle) VALUES ($1, $2, $3)', [vehicleId, h.fecha, h.detalle]);
  }
}

const CHILDREN_SQL = `
  COALESCE((SELECT json_agg(json_build_object('id', g.id, 'descripcion', g.descripcion, 'monto', g.monto) ORDER BY g.id)
            FROM vehicle_gastos g WHERE g.vehicle_id = v.id), '[]') AS gastos,
  COALESCE((SELECT json_agg(json_build_object('id', h.id, 'fecha', h.fecha, 'detalle', h.detalle) ORDER BY h.fecha, h.id)
            FROM vehicle_historial h WHERE h.vehicle_id = v.id), '[]') AS historial`;

// ============================================================
// GET /api/vehicles — Listado liviano: miniatura en lugar de todas las fotos
// ============================================================
router.get('/', ah(async (req, res) => {
  const params = [req.user.tenantId];
  let where = 'v.tenant_id = $1';
  if (req.query.vendido === 'true') where += ' AND v.vendido = true';
  if (req.query.vendido === 'false') where += ' AND v.vendido = false';
  const r = await pool.query(
    `SELECT ${COLS.map(c => 'v.' + c).join(', ')}, v.id, v.created_at,
       COALESCE(v.thumb, (SELECT url FROM vehicle_photos p WHERE p.vehicle_id = v.id ORDER BY orden LIMIT 1)) AS thumb,
       (SELECT COUNT(*)::int FROM vehicle_photos p WHERE p.vehicle_id = v.id) AS cant_fotos,
       ${CHILDREN_SQL}
     FROM vehicles v WHERE ${where} ORDER BY v.created_at DESC`,
    params
  );
  res.json(r.rows);
}));

// GET /api/vehicles/stats/marcas — marcas usadas y personalizadas
router.get('/stats/marcas', ah(async (req, res) => {
  const [usadas, custom] = await Promise.all([
    pool.query('SELECT DISTINCT marca FROM vehicles WHERE tenant_id = $1 AND marca IS NOT NULL ORDER BY marca', [req.user.tenantId]),
    pool.query('SELECT nombre FROM custom_marcas WHERE tenant_id = $1 ORDER BY nombre', [req.user.tenantId]),
  ]);
  res.json({ usadas: usadas.rows.map(r => r.marca), custom: custom.rows.map(r => r.nombre) });
}));

// POST /api/vehicles/stats/marcas — { nombre }
router.post('/stats/marcas', ah(async (req, res) => {
  const nombre = str(req.body.nombre, { required: true, max: 100, field: 'marca' });
  await pool.query('INSERT INTO custom_marcas (tenant_id, nombre) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.tenantId, nombre]);
  res.json({ success: true });
}));

// GET /api/vehicles/:id — Detalle completo con todas las fotos
router.get('/:id', ah(async (req, res) => {
  const r = await pool.query(
    `SELECT v.*,
       COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url) ORDER BY p.orden, p.id)
                 FROM vehicle_photos p WHERE p.vehicle_id = v.id), '[]') AS fotos,
       ${CHILDREN_SQL}
     FROM vehicles v WHERE v.id = $1 AND v.tenant_id = $2`,
    [id(req.params.id, 'Vehículo'), req.user.tenantId]
  );
  if (!r.rows.length) throw notFound('Vehículo no encontrado');
  res.json(r.rows[0]);
}));

// POST /api/vehicles
router.post('/', ah(async (req, res) => {
  const v = parseVehicle(req.body);
  const tenantId = req.user.tenantId;
  const vehicle = await withTransaction(async db => {
    await assertClientInTenant(db, tenantId, v.cliente_venta_id);
    const r = await db.query(
      `INSERT INTO vehicles (tenant_id, ${COLS.join(', ')})
       VALUES ($1, ${COLS.map((_, i) => '$' + (i + 2)).join(', ')}) RETURNING id`,
      [tenantId, ...COLS.map(c => v[c])]
    );
    const vehicleId = r.rows[0].id;
    await saveChildren(db, vehicleId, v, false);
    await syncSale(db, tenantId, vehicleId, v);
    await logActivity(req, `Agregó vehículo: ${vehicleTitle(v)}`, 'vehicle', vehicleId, db);
    return { id: vehicleId };
  });
  res.status(201).json(vehicle);
}));

// PUT /api/vehicles/:id
router.put('/:id', ah(async (req, res) => {
  const vehicleId = id(req.params.id, 'Vehículo');
  const tenantId = req.user.tenantId;
  const v = parseVehicle(req.body);
  await withTransaction(async db => {
    const check = await db.query('SELECT id FROM vehicles WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [vehicleId, tenantId]);
    if (!check.rows.length) throw notFound('Vehículo no encontrado');
    await assertClientInTenant(db, tenantId, v.cliente_venta_id);
    await db.query(
      `UPDATE vehicles SET ${COLS.map((c, i) => `${c} = $${i + 1}`).join(', ')}, updated_at = NOW()
       WHERE id = $${COLS.length + 1} AND tenant_id = $${COLS.length + 2}`,
      [...COLS.map(c => v[c]), vehicleId, tenantId]
    );
    await saveChildren(db, vehicleId, v, true);
    await syncSale(db, tenantId, vehicleId, v);
    await logActivity(req, `Editó vehículo: ${vehicleTitle(v)}`, 'vehicle', vehicleId, db);
  });
  res.json({ success: true, id: vehicleId });
  // Mantener la publicación de MercadoLibre al día (precio / vendido) sin demorar la respuesta
  syncVehicle(tenantId, vehicleId).catch(() => {});
}));

// DELETE /api/vehicles/:id (solo administradores)
router.delete('/:id', adminOnly, ah(async (req, res) => {
  const vehicleId = id(req.params.id, 'Vehículo');
  await withTransaction(async db => {
    const r = await db.query('SELECT titulo, marca, modelo FROM vehicles WHERE id = $1 AND tenant_id = $2', [vehicleId, req.user.tenantId]);
    if (!r.rows.length) throw notFound('Vehículo no encontrado');
    await db.query('DELETE FROM sales WHERE vehicle_id = $1 AND tenant_id = $2', [vehicleId, req.user.tenantId]);
    await db.query('DELETE FROM vehicles WHERE id = $1 AND tenant_id = $2', [vehicleId, req.user.tenantId]);
    await logActivity(req, `Eliminó vehículo: ${vehicleTitle(r.rows[0])}`, 'vehicle', vehicleId, db);
  });
  res.json({ success: true });
}));

module.exports = router;
