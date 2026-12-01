const express = require('express');
const { pool } = require('../database');
const { authMiddleware, adminOnly } = require('../middleware/auth');
const { ah, str, num, image, logActivity } = require('../lib/http');

const router = express.Router();

// Valores iniciales del simulador de financiación (cada concesionario los ajusta)
const FINANCE_DEFAULTS = {
  entidad: '',
  tna: null,
  cuotas: 12,
  anticipo_pct: 30,
  quebranto_pct: 0,
  prenda_pct: 3,
  prenda_incluida: true,
  gastos_otorgamiento: 0,
  gasto_mensual: 0,
  iva_intereses: false,
  cft_informado: null,
};

async function tenantPayload(tenantId) {
  const r = await pool.query(
    'SELECT id, nombre, direccion, telefono, email, logo, settings FROM tenants WHERE id = $1',
    [tenantId]
  );
  const t = r.rows[0];
  if (!t) return null;
  const settings = t.settings || {};
  return {
    id: t.id,
    nombre: t.nombre,
    direccion: t.direccion,
    telefono: t.telefono,
    email: t.email,
    logo: t.logo,
    finance: { ...FINANCE_DEFAULTS, ...(settings.finance || {}) },
  };
}

router.use(authMiddleware);

// GET /api/tenant — Datos, logo y configuración del concesionario (todos los usuarios)
router.get('/', ah(async (req, res) => {
  res.json(await tenantPayload(req.user.tenantId));
}));

// PUT /api/tenant — Datos del concesionario (admin)
router.put('/', adminOnly, ah(async (req, res) => {
  const nombre = str(req.body.nombre, { required: true, max: 120, field: 'nombre' });
  const direccion = str(req.body.direccion, { max: 255, field: 'dirección' });
  const telefono = str(req.body.telefono, { max: 50, field: 'teléfono' });
  const email = str(req.body.email, { max: 255, field: 'email' });
  await pool.query(
    'UPDATE tenants SET nombre=$1, direccion=$2, telefono=$3, email=$4, updated_at=NOW() WHERE id=$5',
    [nombre, direccion, telefono, email, req.user.tenantId]
  );
  await logActivity(req, 'Actualizó los datos del concesionario', 'tenant');
  res.json(await tenantPayload(req.user.tenantId));
}));

// PUT /api/tenant/logo — { logo: dataURL | null } (admin). Lo ven todos los usuarios del concesionario.
router.put('/logo', adminOnly, ah(async (req, res) => {
  const logo = image(req.body.logo, { maxBytes: 600 * 1024, field: 'logo' });
  await pool.query('UPDATE tenants SET logo=$1, updated_at=NOW() WHERE id=$2', [logo, req.user.tenantId]);
  await logActivity(req, logo ? 'Actualizó el logo del concesionario' : 'Quitó el logo del concesionario', 'tenant');
  res.json(await tenantPayload(req.user.tenantId));
}));

// PUT /api/tenant/finance — valores predeterminados del simulador (admin)
router.put('/finance', adminOnly, ah(async (req, res) => {
  const b = req.body || {};
  const finance = {
    entidad: str(b.entidad, { max: 120, field: 'entidad' }) || '',
    tna: num(b.tna, { min: 0, max: 1000, field: 'TNA' }),
    cuotas: num(b.cuotas, { min: 1, max: 120, int: true, field: 'cuotas' }) ?? FINANCE_DEFAULTS.cuotas,
    anticipo_pct: num(b.anticipo_pct, { min: 0, max: 100, field: 'anticipo' }) ?? 0,
    quebranto_pct: num(b.quebranto_pct, { min: 0, max: 100, field: 'quebranto' }) ?? 0,
    prenda_pct: num(b.prenda_pct, { min: 0, max: 100, field: 'prenda' }) ?? 0,
    prenda_incluida: Boolean(b.prenda_incluida),
    gastos_otorgamiento: num(b.gastos_otorgamiento, { min: 0, max: 1e10, field: 'gastos de otorgamiento' }) ?? 0,
    gasto_mensual: num(b.gasto_mensual, { min: 0, max: 1e9, field: 'gasto mensual' }) ?? 0,
    iva_intereses: Boolean(b.iva_intereses),
    cft_informado: num(b.cft_informado, { min: 0, max: 2000, field: 'CFT informado' }),
  };
  await pool.query(
    `UPDATE tenants SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{finance}', $1::jsonb), updated_at = NOW()
     WHERE id = $2`,
    [JSON.stringify(finance), req.user.tenantId]
  );
  await logActivity(req, 'Actualizó los valores predeterminados de financiación', 'tenant');
  res.json(await tenantPayload(req.user.tenantId));
}));

// ── Datos de ejemplo (solo administradores) ──
const demo = require('../services/demoData');

router.get('/demo-data', adminOnly, ah(async (req, res) => {
  res.json(await demo.countDemo(req.user.tenantId, pool));
}));

router.post('/demo-data', adminOnly, ah(async (req, res) => {
  const r = await demo.loadDemoData(req.user.tenantId);
  await logActivity(req, `Cargó datos de ejemplo (${r.vehiculos} vehículos, ${r.clientes} clientes)`, 'tenant');
  res.status(201).json(r);
}));

router.delete('/demo-data', adminOnly, ah(async (req, res) => {
  const r = await demo.deleteDemoData(req.user.tenantId);
  await logActivity(req, `Borró los datos de ejemplo (${r.vehiculos} vehículos, ${r.clientes} clientes)`, 'tenant');
  res.json(r);
}));

module.exports = router;
module.exports.tenantPayload = tenantPayload;
