const express = require('express');
const { pool, withTransaction } = require('../database');
const { authMiddleware, adminOnly } = require('../middleware/auth');
const { ah, str, id, badRequest, notFound, logActivity } = require('../lib/http');

const router = express.Router();
router.use(authMiddleware);

function parseClient(b) {
  const email = str(b.email, { max: 255, field: 'email' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('El email del cliente no es válido');
  return {
    nombre: str(b.nombre, { required: true, max: 255, field: 'nombre' }),
    telefono: str(b.telefono, { max: 50, field: 'teléfono' }),
    email: email ? email.toLowerCase() : null,
    dni: str(b.dni, { max: 20, field: 'DNI' }),
    direccion: str(b.direccion, { max: 500, field: 'dirección' }),
    notas: str(b.notas, { max: 5000, field: 'notas' }),
    vehiculo_id: b.vehiculo_id ? id(b.vehiculo_id, 'Vehículo') : null,
  };
}

// Vincula el cliente con el vehículo que compró (una compra por cliente desde esta pantalla)
async function linkVehicle(db, tenantId, clientId, vehicleId) {
  const prev = await db.query('SELECT vehicle_id FROM sales WHERE tenant_id = $1 AND client_id = $2', [tenantId, clientId]);
  for (const p of prev.rows) {
    await db.query('UPDATE vehicles SET cliente_venta_id = NULL WHERE id = $1 AND tenant_id = $2 AND cliente_venta_id = $3', [p.vehicle_id, tenantId, clientId]);
  }
  await db.query('DELETE FROM sales WHERE tenant_id = $1 AND client_id = $2', [tenantId, clientId]);
  if (!vehicleId) return;
  const v = await db.query('SELECT id, precio_venta, fecha_venta FROM vehicles WHERE id = $1 AND tenant_id = $2', [vehicleId, tenantId]);
  if (!v.rows.length) throw badRequest('El vehículo indicado no existe');
  await db.query('DELETE FROM sales WHERE tenant_id = $1 AND vehicle_id = $2', [tenantId, vehicleId]);
  await db.query(
    'INSERT INTO sales (tenant_id, vehicle_id, client_id, precio_final, fecha) VALUES ($1, $2, $3, $4, COALESCE($5, CURRENT_DATE))',
    [tenantId, vehicleId, clientId, v.rows[0].precio_venta, v.rows[0].fecha_venta]
  );
  await db.query('UPDATE vehicles SET cliente_venta_id = $1 WHERE id = $2 AND tenant_id = $3', [clientId, vehicleId, tenantId]);
}

// GET /api/clients — cada cliente con su compra más reciente (sin duplicar filas)
router.get('/', ah(async (req, res) => {
  const r = await pool.query(
    `SELECT c.*, s.vehicle_id, v.titulo AS vehiculo_titulo, v.marca AS vehiculo_marca,
            v.modelo AS vehiculo_modelo, v.patente AS vehiculo_patente
     FROM clients c
     LEFT JOIN LATERAL (SELECT vehicle_id FROM sales WHERE client_id = c.id AND tenant_id = c.tenant_id
                        ORDER BY created_at DESC LIMIT 1) s ON true
     LEFT JOIN vehicles v ON v.id = s.vehicle_id
     WHERE c.tenant_id = $1
     ORDER BY c.created_at DESC`,
    [req.user.tenantId]
  );
  res.json(r.rows);
}));

// POST /api/clients
router.post('/', ah(async (req, res) => {
  const c = parseClient(req.body);
  const created = await withTransaction(async db => {
    const r = await db.query(
      `INSERT INTO clients (tenant_id, nombre, telefono, email, dni, direccion, notas)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [req.user.tenantId, c.nombre, c.telefono, c.email, c.dni, c.direccion, c.notas]
    );
    if (c.vehiculo_id) await linkVehicle(db, req.user.tenantId, r.rows[0].id, c.vehiculo_id);
    await logActivity(req, `Agregó cliente: ${c.nombre}`, 'client', r.rows[0].id, db);
    return r.rows[0];
  });
  res.status(201).json(created);
}));

// PUT /api/clients/:id
router.put('/:id', ah(async (req, res) => {
  const clientId = id(req.params.id, 'Cliente');
  const c = parseClient(req.body);
  await withTransaction(async db => {
    const r = await db.query(
      `UPDATE clients SET nombre=$1, telefono=$2, email=$3, dni=$4, direccion=$5, notas=$6, updated_at=NOW()
       WHERE id=$7 AND tenant_id=$8 RETURNING id`,
      [c.nombre, c.telefono, c.email, c.dni, c.direccion, c.notas, clientId, req.user.tenantId]
    );
    if (!r.rows.length) throw notFound('Cliente no encontrado');
    await linkVehicle(db, req.user.tenantId, clientId, c.vehiculo_id);
    await logActivity(req, `Editó cliente: ${c.nombre}`, 'client', clientId, db);
  });
  res.json({ success: true });
}));

// DELETE /api/clients/:id (solo administradores)
router.delete('/:id', adminOnly, ah(async (req, res) => {
  const clientId = id(req.params.id, 'Cliente');
  await withTransaction(async db => {
    const r = await db.query('SELECT nombre FROM clients WHERE id = $1 AND tenant_id = $2', [clientId, req.user.tenantId]);
    if (!r.rows.length) throw notFound('Cliente no encontrado');
    await db.query('UPDATE vehicles SET cliente_venta_id = NULL WHERE tenant_id = $1 AND cliente_venta_id = $2', [req.user.tenantId, clientId]);
    await db.query('DELETE FROM sales WHERE tenant_id = $1 AND client_id = $2', [req.user.tenantId, clientId]);
    await db.query('DELETE FROM clients WHERE id = $1 AND tenant_id = $2', [clientId, req.user.tenantId]);
    await logActivity(req, `Eliminó cliente: ${r.rows[0].nombre}`, 'client', clientId, db);
  });
  res.json({ success: true });
}));

module.exports = router;
