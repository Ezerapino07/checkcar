// ============================================================
// Datos de ejemplo para probar el sistema de punta a punta.
// Todo lo que se carga queda marcado con is_demo = true, así se puede
// borrar después sin tocar los datos reales del concesionario.
// Las fechas son relativas a hoy para que el tablero y los reportes
// siempre muestren actividad reciente.
// ============================================================
const { withTransaction } = require('../database');

const VENDEDORES = ['Carlos Ruiz', 'Laura Méndez', 'Martín Sosa'];

// [marca, modelo, version, anio, km, combustible, transmision, puertas, compra, venta, minimo,
//  diasEnStock, estado, ubicacion, procedencia, patente, gastos[[desc, monto]], notas]
const STOCK = [
  ['Toyota', 'Corolla', '2.0 XEI CVT', 2021, 58000, 'Nafta', 'CVT', 4, 22500000, 27900000, 26500000, 12, 'Disponible', 'Salón principal', 'Compra directa', 'AE 321 KD', [['Service completo', 380000], ['Pulido y tratamiento cerámico', 250000]], 'Único dueño, services oficiales.'],
  ['Volkswagen', 'Amarok', '3.0 V6 Highline 4x4', 2020, 96000, 'Diésel', 'Automática', 4, 36000000, 43500000, 41000000, 48, 'Disponible', 'Salón principal', 'Tomado en parte de pago', 'AD 118 PJ', [['Cubiertas nuevas', 1450000]], 'Con cúpula y barra antivuelco.'],
  ['Fiat', 'Cronos', '1.3 Drive GSE', 2022, 34000, 'Nafta', 'Manual', 4, 13200000, 16400000, 15500000, 6, 'Disponible', 'Salón principal', 'Compra directa', 'AF 552 TR', [], 'Ideal primer auto, muy económico.'],
  ['Ford', 'Ranger', '3.2 XLS 4x2', 2019, 128000, 'Diésel', 'Manual', 4, 25500000, 30500000, 29000000, 95, 'Disponible', 'Depósito', 'Consignación', 'AC 904 LM', [['Embrague', 920000], ['Lavado de motor', 60000]], 'Consignación: confirmar precio con el dueño antes de cerrar.'],
  ['Peugeot', '208', '1.6 Feline Tiptronic', 2021, 41000, 'Nafta', 'Automática', 5, 15800000, 19600000, 18800000, 21, 'Reservado', 'Salón principal', 'Compra directa', 'AE 077 HB', [['Service 40.000 km', 290000]], 'Reservado con seña de $500.000.'],
  ['Chevrolet', 'Tracker', '1.2 Turbo Premier AT', 2023, 22000, 'Nafta', 'Automática', 5, 24800000, 29800000, 28500000, 33, 'Disponible', 'Sucursal 1', 'Compra directa', 'AG 410 ZN', [], 'Garantía de fábrica vigente.'],
  ['Renault', 'Kangoo', '1.6 Stepway', 2018, 142000, 'Nafta', 'Manual', 5, 10500000, 13200000, 12400000, 128, 'En preparación', 'Depósito', 'Tomado en parte de pago', 'AB 665 QE', [['Chapa y pintura puerta lateral', 680000], ['Tren delantero', 410000]], 'Stock estancado: revisar precio.'],
  ['Toyota', 'Hilux', '2.8 SRX 4x4 AT', 2022, 61000, 'Diésel', 'Automática', 4, 41500000, 49900000, 47500000, 17, 'Disponible', 'Salón principal', 'Compra directa', 'AF 230 YW', [['Service oficial', 520000]], ''],
  ['Volkswagen', 'Gol Trend', '1.6 Trendline', 2017, 98000, 'Nafta', 'Manual', 5, 7900000, 9800000, 9200000, 64, 'Disponible', 'Sucursal 1', 'Tomado en parte de pago', 'AA 812 GT', [], 'Acepta financiación.'],
];

// Vendidos: [...mismo formato..., diasDesdeVenta, clienteIdx, vendedorIdx]
const SOLD = [
  ['Toyota', 'Etios', '1.5 XLS', 2020, 67000, 'Nafta', 'Manual', 5, 10800000, 13500000, 12900000, 40, 8, 0, 0, 'AD 450 RT', [['Service', 210000]]],
  ['Jeep', 'Renegade', '1.8 Sport AT', 2021, 52000, 'Nafta', 'Automática', 5, 21000000, 25800000, 24500000, 36, 25, 1, 1, 'AE 990 MK', []],
  ['Fiat', 'Toro', '2.0 Freedom 4x4 AT', 2020, 88000, 'Diésel', 'Automática', 4, 27500000, 33200000, 31500000, 51, 47, 2, 0, 'AD 276 FS', [['Cubiertas', 1100000]]],
  ['Honda', 'HR-V', '1.8 EXL CVT', 2019, 79000, 'Nafta', 'CVT', 5, 19800000, 24100000, 23000000, 30, 70, 3, 2, 'AC 615 NP', []],
  ['Ford', 'Ka', '1.5 SE', 2019, 71000, 'Nafta', 'Manual', 5, 8300000, 10400000, 9900000, 22, 101, 4, 1, 'AC 338 BD', [['Batería', 160000]]],
  ['Volkswagen', 'Taos', '1.4 TSI Highline', 2022, 39000, 'Nafta', 'Automática', 5, 31000000, 37400000, 36000000, 44, 132, 5, 0, 'AF 108 KX', []],
  ['Citroën', 'C4 Cactus', '1.6 Feel', 2021, 46000, 'Nafta', 'Manual', 5, 14100000, 17300000, 16500000, 27, 160, 6, 2, 'AE 524 WL', [['Service', 240000]]],
];

const CLIENTES = [
  ['Juan Pérez', '351 555-0101', 'juan.perez@ejemplo.com', '28.456.123', 'Bv. San Juan 450, Córdoba', 'Pagó con transferencia.'],
  ['María González', '351 555-0102', 'maria.gonzalez@ejemplo.com', '31.902.554', 'Av. Colón 1820, Córdoba', 'Financió el 50% a 24 cuotas.'],
  ['Roberto Díaz', '3543 55-0103', 'roberto.diaz@ejemplo.com', '22.115.870', 'Ruta 9 km 712, Jesús María', 'Entregó una Partner 2015 en parte de pago.'],
  ['Lucía Fernández', '351 555-0104', 'lucia.fernandez@ejemplo.com', '35.667.201', 'Obispo Trejo 77, Córdoba', ''],
  ['Diego Romero', '351 555-0105', 'diego.romero@ejemplo.com', '38.004.912', 'Av. Vélez Sarsfield 3300, Córdoba', 'Primer auto.'],
  ['Sofía Castro', '351 555-0106', 'sofia.castro@ejemplo.com', '30.778.345', 'Rafael Núñez 4500, Córdoba', 'Cliente recurrente.'],
  ['Pablo Herrera', '351 555-0107', 'pablo.herrera@ejemplo.com', '33.219.680', 'La Cañada 1200, Córdoba', ''],
  // Interesados (sin compra todavía)
  ['Ana Torres', '351 555-0108', 'ana.torres@ejemplo.com', '', '', 'Interesada en la Hilux. Volver a llamar el viernes.'],
  ['Martín Aguirre', '351 555-0109', 'martin.aguirre@ejemplo.com', '', '', 'Busca SUV automática hasta $30 M. Pidió simulación de financiación.'],
  ['Valeria Ríos', '351 555-0110', '', '', '', 'Consultó por el Cronos por WhatsApp.'],
];

async function countDemo(tenantId, db) {
  const r = await db.query(
    `SELECT (SELECT COUNT(*) FROM vehicles WHERE tenant_id = $1 AND is_demo)::int AS vehiculos,
            (SELECT COUNT(*) FROM clients WHERE tenant_id = $1 AND is_demo)::int AS clientes`,
    [tenantId]
  );
  return r.rows[0];
}

async function insertVehicle(db, tenantId, row, { vendido = false, diasVenta = null, vendedor = null, estado }) {
  const [marca, modelo, version, anio, km, comb, trans, puertas, compra, venta, minimo, dias, , ubicacion, procedencia, patente, gastos, notas] = row;
  const r = await db.query(
    `INSERT INTO vehicles (tenant_id, is_demo, titulo, marca, modelo, version, anio, kilometros, combustible, transmision, puertas,
       condicion, precio_compra, precio_venta, precio_minimo, fecha_ingreso, fecha_venta, estado, ubicacion, procedencia,
       patente, vendido, vendedor, anotaciones, descripcion)
     VALUES ($1, true, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Usado', $11, $12, $13,
       CURRENT_DATE - $14::int, CASE WHEN $15::int IS NULL THEN NULL ELSE CURRENT_DATE - $15::int END,
       $16, $17, $18, $19, $20, $21, $22, $23)
     RETURNING id`,
    [tenantId, `${marca} ${modelo} ${version} ${anio}`, marca, modelo, version, anio, km, comb, trans, puertas,
      compra, venta, minimo, dias + (diasVenta || 0), diasVenta, estado, ubicacion || 'Salón principal',
      procedencia || 'Compra directa', patente, vendido, vendedor, `[Ejemplo] ${notas || ''}`.trim(),
      `${marca} ${modelo} ${version} ${anio}, ${km.toLocaleString('es-AR')} km. Vehículo de ejemplo para probar el sistema.`]
  );
  const vid = r.rows[0].id;
  for (const [desc, monto] of gastos) {
    await db.query('INSERT INTO vehicle_gastos (vehicle_id, descripcion, monto) VALUES ($1, $2, $3)', [vid, desc, monto]);
  }
  await db.query(
    `INSERT INTO vehicle_historial (vehicle_id, fecha, detalle) VALUES ($1, CURRENT_DATE - $2::int, $3)`,
    [vid, dias + (diasVenta || 0), `Ingresó al stock (${procedencia || 'Compra directa'})`]
  );
  return vid;
}

async function loadDemoData(tenantId) {
  return withTransaction(async db => {
    const existing = await countDemo(tenantId, db);
    if (existing.vehiculos || existing.clientes) {
      const err = new Error('Ya hay datos de ejemplo cargados. Borralos primero si querés volver a cargarlos.');
      err.status = 409; err.expose = true;
      throw err;
    }

    const clientIds = [];
    for (const [nombre, telefono, email, dni, direccion, notas] of CLIENTES) {
      const r = await db.query(
        `INSERT INTO clients (tenant_id, is_demo, nombre, telefono, email, dni, direccion, notas)
         VALUES ($1, true, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [tenantId, nombre, telefono || null, email || null, dni || null, direccion || null, `[Ejemplo] ${notas}`.trim()]
      );
      clientIds.push(r.rows[0].id);
    }

    for (const row of STOCK) await insertVehicle(db, tenantId, row, { estado: row[12] });

    for (const row of SOLD) {
      const [, , , , , , , , , venta, , , diasVenta, clienteIdx, vendedorIdx, patente, gastos] = row;
      const full = [...row.slice(0, 12), 'Vendido', 'Salón principal', 'Compra directa', patente, gastos, ''];
      const vid = await insertVehicle(db, tenantId, full, {
        vendido: true, diasVenta, vendedor: VENDEDORES[vendedorIdx], estado: 'Vendido',
      });
      const clientId = clientIds[clienteIdx];
      await db.query('UPDATE vehicles SET cliente_venta_id = $1 WHERE id = $2', [clientId, vid]);
      await db.query(
        `INSERT INTO sales (tenant_id, vehicle_id, client_id, precio_final, fecha, notas)
         VALUES ($1, $2, $3, $4, CURRENT_DATE - $5::int, '[Ejemplo]')`,
        [tenantId, vid, clientId, venta, diasVenta]
      );
      await db.query(
        `INSERT INTO vehicle_historial (vehicle_id, fecha, detalle) VALUES ($1, CURRENT_DATE - $2::int, $3)`,
        [vid, diasVenta, `Vendido por ${VENDEDORES[vendedorIdx]}`]
      );
    }

    return countDemo(tenantId, db);
  });
}

async function deleteDemoData(tenantId) {
  return withTransaction(async db => {
    const before = await countDemo(tenantId, db);
    const demoVehicles = `SELECT id FROM vehicles WHERE tenant_id = $1 AND is_demo`;
    const demoClients = `SELECT id FROM clients WHERE tenant_id = $1 AND is_demo`;
    // Desvincular datos reales que se hayan asociado a registros de ejemplo durante las pruebas
    await db.query(`UPDATE vehicles SET cliente_venta_id = NULL WHERE tenant_id = $1 AND NOT is_demo AND cliente_venta_id IN (${demoClients})`, [tenantId]);
    await db.query(`DELETE FROM sales WHERE tenant_id = $1 AND (vehicle_id IN (${demoVehicles}) OR client_id IN (${demoClients}))`, [tenantId]);
    // Fotos, gastos, historial y publicaciones se borran en cascada
    await db.query('DELETE FROM vehicles WHERE tenant_id = $1 AND is_demo', [tenantId]);
    await db.query('DELETE FROM clients WHERE tenant_id = $1 AND is_demo', [tenantId]);
    return before;
  });
}

module.exports = { loadDemoData, deleteDemoData, countDemo };
