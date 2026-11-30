import { today, daysBetween } from './format';

export const DEF_MARCAS = ['Alfa Romeo', 'Audi', 'BAIC', 'BMW', 'BYD', 'Chery', 'Chevrolet', 'Citroën', 'Dodge', 'DS', 'Fiat', 'Ford',
  'Geely', 'Haval', 'Honda', 'Hyundai', 'Isuzu', 'Iveco', 'JAC', 'Jaguar', 'Jeep', 'Kia', 'Land Rover', 'Lexus', 'Mazda',
  'Mercedes-Benz', 'Mini', 'Mitsubishi', 'Nissan', 'Peugeot', 'Porsche', 'Ram', 'Renault', 'Subaru', 'Suzuki', 'Toyota',
  'Volkswagen', 'Volvo'];
export const TRANSMISIONES = ['Manual', 'Automática', 'CVT', 'Secuencial'];
export const COMBUSTIBLES = ['Nafta', 'Diésel', 'GNC', 'Nafta/GNC', 'Híbrido', 'Híbrido/Nafta', 'Mild Hybrid', 'Eléctrico'];
export const CONDICIONES = ['Usado', '0km'];
export const ESTADOS = ['Disponible', 'Reservado', 'En preparación', 'Vendido'];
export const PROCEDENCIAS = ['Compra directa', 'Tomado en parte de pago', 'Consignación'];
export const UBICACIONES = ['Salón principal', 'Depósito', 'Sucursal 1', 'Sucursal 2', 'Sucursal 3'];
export const ESTADOS_COMP = ['Excelente', 'Muy Bueno', 'Bueno', 'Regular', 'Malo'];
export const ALERT_DAYS = 45;

export const ESTADO_TONE = { Disponible: 'blue', Reservado: 'amber', Vendido: 'green', 'En preparación': 'purple' };
export const COMP_TONE = { Excelente: 'green', 'Muy Bueno': 'green', Bueno: 'amber', Regular: 'amber', Malo: 'red' };

export const vehicleTitle = v => v?.titulo || [v?.marca, v?.modelo, v?.version].filter(Boolean).join(' ') || 'Vehículo sin nombre';

export const emptyVehicle = () => ({
  id: 0, titulo: '', marca: '', modelo: '', anio: '', motor: '', version: '', transmision: 'Manual',
  combustible: '', puertas: '', condicion: 'Usado', kilometros: '', fechaIngreso: today(), fechaVenta: '',
  patente: '', chasis: '', nroMotor: '', precioCompra: '', precioVenta: '', precioMinimo: '', descripcion: '',
  anotaciones: '', estado: 'Disponible', procedencia: 'Compra directa', ubicacion: 'Salón principal',
  estadoCubiertas: 'Bueno', estadoPintura: 'Bueno', estadoMotor: 'Bueno', estadoInterior: 'Bueno',
  fotos: [], gastos: [], historial: [], vendido: false, vendedor: '', clienteVentaId: '', thumb: null,
});

const d10 = v => (v ? String(v).slice(0, 10) : '');
const s = v => (v === null || v === undefined ? '' : String(v));

export function fromApiVehicle(v) {
  return {
    id: v.id,
    titulo: s(v.titulo), marca: s(v.marca), modelo: s(v.modelo), anio: s(v.anio), motor: s(v.motor),
    version: s(v.version), transmision: v.transmision || 'Manual', combustible: s(v.combustible), puertas: s(v.puertas),
    condicion: v.condicion || 'Usado', kilometros: s(v.kilometros), fechaIngreso: d10(v.fecha_ingreso),
    fechaVenta: d10(v.fecha_venta), patente: s(v.patente), chasis: s(v.chasis), nroMotor: s(v.nro_motor),
    precioCompra: s(v.precio_compra), precioVenta: s(v.precio_venta), precioMinimo: s(v.precio_minimo),
    descripcion: s(v.descripcion), anotaciones: s(v.anotaciones), estado: v.estado || 'Disponible',
    procedencia: v.procedencia || 'Compra directa', ubicacion: s(v.ubicacion),
    estadoCubiertas: v.estado_cubiertas || 'Bueno', estadoPintura: v.estado_pintura || 'Bueno',
    estadoMotor: v.estado_motor || 'Bueno', estadoInterior: v.estado_interior || 'Bueno',
    vendido: Boolean(v.vendido), vendedor: s(v.vendedor), clienteVentaId: v.cliente_venta_id ? String(v.cliente_venta_id) : '',
    thumb: v.thumb || null,
    cantFotos: v.cant_fotos ?? (v.fotos || []).length,
    // En el detalle las fotos vienen como [{id, url}]
    fotos: (v.fotos || []).map(f => (typeof f === 'string' ? { url: f } : f)),
    gastos: (v.gastos || []).map(g => ({ descripcion: s(g.descripcion), monto: s(g.monto) })),
    historial: (v.historial || []).map(h => ({ fecha: d10(h.fecha), detalle: s(h.detalle) })),
    createdAt: v.created_at,
  };
}

const n = v => (v === '' || v === null || v === undefined ? null : Number(v));

export function toApiVehicle(f) {
  return {
    titulo: f.titulo, marca: f.marca, modelo: f.modelo, anio: n(f.anio), motor: f.motor, version: f.version,
    transmision: f.transmision, combustible: f.combustible || null, puertas: n(f.puertas), condicion: f.condicion,
    kilometros: n(f.kilometros), fecha_ingreso: f.fechaIngreso || null, fecha_venta: f.fechaVenta || null,
    patente: f.patente, chasis: f.chasis, nro_motor: f.nroMotor, precio_compra: n(f.precioCompra),
    precio_venta: n(f.precioVenta), precio_minimo: n(f.precioMinimo), descripcion: f.descripcion,
    anotaciones: f.anotaciones, estado: f.estado, procedencia: f.procedencia, ubicacion: f.ubicacion,
    estado_cubiertas: f.estadoCubiertas, estado_pintura: f.estadoPintura, estado_motor: f.estadoMotor,
    estado_interior: f.estadoInterior, vendedor: f.vendedor || null,
    cliente_venta_id: f.estado === 'Vendido' && f.clienteVentaId ? Number(f.clienteVentaId) : null,
    thumb: f.thumb || null,
    // Fotos ya guardadas viajan solo con su id; las nuevas con la imagen
    fotos: (f.fotos || []).map(p => (p.id ? { id: p.id } : { url: p.url })),
    gastos: (f.gastos || []).filter(g => g.descripcion || g.monto).map(g => ({ descripcion: g.descripcion, monto: n(g.monto) })),
    historial: (f.historial || []).filter(h => h.detalle),
  };
}

export function profit(v) {
  const compra = Number(v.precioCompra) || 0;
  const venta = Number(v.precioVenta) || 0;
  const gastos = (v.gastos || []).reduce((a, g) => a + (Number(g.monto) || 0), 0);
  const inversion = compra + gastos;
  const ganancia = venta - inversion;
  return { ganancia, pct: inversion > 0 ? (ganancia / inversion) * 100 : 0, gastos, inversion };
}

export const daysInStock = v => (v.fechaIngreso ? daysBetween(v.fechaIngreso, v.fechaVenta || today()) : null);
