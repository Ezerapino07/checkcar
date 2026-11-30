import { useMemo, useState } from 'react';
import { useData } from '../context/data';
import { useAuth } from '../context/auth';
import { useUi } from '../context/ui';
import { api } from '../lib/api';
import { exportCsv } from '../lib/export';
import { printDocument, td, th, table } from '../lib/print';
import { fmtKm, fmtMoney, today, daysBetween } from '../lib/format';
import { vehicleTitle, profit, ESTADO_TONE, ESTADOS, CONDICIONES, TRANSMISIONES, ALERT_DAYS } from '../lib/vehicle';
import { Badge, Button, Card, Empty, Input, PageHeader, SearchInput, Select } from '../components/ui';
import VehicleForm from '../components/VehicleForm';
import VehicleDetail from '../components/VehicleDetail';
import { I } from '../components/icons';

export function VehicleCard({ v, onOpen, onEdit, onDelete, canDelete }) {
  const dias = v.fechaIngreso && !v.vendido ? daysBetween(v.fechaIngreso, today()) : null;
  const old = dias !== null && dias >= ALERT_DAYS;
  return (
    <article className="card vcard">
      <div className="vcard-media" onClick={() => onOpen(v)} role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && onOpen(v)} aria-label={`Ver ${vehicleTitle(v)}`}>
        {v.thumb ? <img src={v.thumb} alt="" loading="lazy" /> : <I.Image size={32} />}
        <div className="vcard-tags">
          <Badge tone={ESTADO_TONE[v.estado]} className="badge-solid">{v.estado}</Badge>
          {old && <Badge tone="red" className="badge-solid" ><I.Clock size={12} /> {dias} días</Badge>}
        </div>
      </div>
      <div className="vcard-body">
        <div className="vcard-title truncate" title={vehicleTitle(v)}>{vehicleTitle(v)}</div>
        <div className="vcard-meta">{[v.anio, fmtKm(v.kilometros), v.transmision, v.combustible].filter(Boolean).join(' · ') || '—'}</div>
        <div className="row-between mt-1">
          <div className="vcard-price">{v.precioVenta ? fmtMoney(v.precioVenta) : <span className="faint small">Sin precio</span>}</div>
          {v.condicion === '0km' && <Badge tone="purple">0 km</Badge>}
        </div>
        {v.patente && <div className="tiny faint">{v.patente} · {v.ubicacion || 'Sin ubicación'}</div>}
      </div>
      <div className="vcard-actions">
        <Button size="sm" className="grow" onClick={() => onOpen(v)} icon={<I.Eye size={15} />}>Ver</Button>
        <Button size="sm" className="grow" onClick={() => onEdit(v)} icon={<I.Edit size={15} />}>Editar</Button>
        {canDelete && <Button size="sm" variant="ghost" onClick={() => onDelete(v)} aria-label="Eliminar" icon={<I.Trash size={15} />} />}
      </div>
    </article>
  );
}

const SORTS = {
  recent: ['Más recientes', (a, b) => b.id - a.id],
  oldest: ['Más días en stock', (a, b) => (a.fechaIngreso || '').localeCompare(b.fechaIngreso || '')],
  price_asc: ['Precio: menor a mayor', (a, b) => (+a.precioVenta || 0) - (+b.precioVenta || 0)],
  price_desc: ['Precio: mayor a menor', (a, b) => (+b.precioVenta || 0) - (+a.precioVenta || 0)],
  km_asc: ['Menos kilómetros', (a, b) => (+a.kilometros || 0) - (+b.kilometros || 0)],
  year_desc: ['Más nuevos', (a, b) => (+b.anio || 0) - (+a.anio || 0)],
};
const EMPTY_FILTERS = { q: '', marca: '', estado: '', condicion: '', transmision: '', precioMin: '', precioMax: '', anioMin: '', anioMax: '', kmMax: '' };

export default function Vehicles() {
  const { stock, reloadVehicles } = useData();
  const { tenant, isAdmin } = useAuth();
  const { confirm, toast } = useUi();
  const [fl, setFl] = useState(EMPTY_FILTERS);
  const [sort, setSort] = useState('recent');
  const [more, setMore] = useState(false);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(null); // { id, edit }
  const set = (k, v) => setFl(o => ({ ...o, [k]: v }));

  const marcas = useMemo(() => [...new Set(stock.map(v => v.marca).filter(Boolean))].sort(), [stock]);
  const list = useMemo(() => {
    const q = fl.q.trim().toLowerCase();
    const n = v => Number(v) || 0;
    return stock.filter(v =>
      (!q || [v.titulo, v.marca, v.modelo, v.version, v.patente].some(x => (x || '').toLowerCase().includes(q)))
      && (!fl.marca || v.marca === fl.marca) && (!fl.estado || v.estado === fl.estado)
      && (!fl.condicion || v.condicion === fl.condicion) && (!fl.transmision || v.transmision === fl.transmision)
      && (!fl.precioMin || n(v.precioVenta) >= n(fl.precioMin)) && (!fl.precioMax || n(v.precioVenta) <= n(fl.precioMax))
      && (!fl.anioMin || n(v.anio) >= n(fl.anioMin)) && (!fl.anioMax || n(v.anio) <= n(fl.anioMax))
      && (!fl.kmMax || n(v.kilometros) <= n(fl.kmMax))
    ).sort(SORTS[sort][1]);
  }, [stock, fl, sort]);
  const activeFilters = Object.entries(fl).filter(([k, v]) => k !== 'q' && v).length;

  const del = async v => {
    if (!(await confirm({ title: 'Eliminar vehículo', message: `Se va a eliminar "${vehicleTitle(v)}" con sus fotos, gastos e historial. Esta acción no se puede deshacer.`, confirmText: 'Eliminar', danger: true }))) return;
    try { await api.del(`/vehicles/${v.id}`); await reloadVehicles(); toast.success('Vehículo eliminado'); }
    catch (e) { toast.error(e.message); }
  };

  const exportExcel = () => exportCsv(list, [
    { label: 'Vehículo', get: vehicleTitle }, { label: 'Marca', key: 'marca' }, { label: 'Modelo', key: 'modelo' },
    { label: 'Versión', key: 'version' }, { label: 'Año', key: 'anio' }, { label: 'Km', key: 'kilometros' },
    { label: 'Combustible', key: 'combustible' }, { label: 'Transmisión', key: 'transmision' }, { label: 'Condición', key: 'condicion' },
    { label: 'Patente', key: 'patente' }, { label: 'Estado', key: 'estado' }, { label: 'Ubicación', key: 'ubicacion' },
    { label: 'Fecha ingreso', key: 'fechaIngreso' }, { label: 'Precio compra', key: 'precioCompra' },
    { label: 'Precio venta', key: 'precioVenta' }, { label: 'Precio mínimo', key: 'precioMinimo' },
    { label: 'Gastos', get: v => profit(v).gastos }, { label: 'Ganancia estimada', get: v => profit(v).ganancia },
  ], 'catalogo');

  const exportPdf = () => printDocument({
    tenant, title: 'Catálogo de vehículos', subtitle: `${list.length} vehículo(s) en stock`, landscape: true,
    body: table(
      ['Vehículo', 'Año', 'Km', 'Transmisión', 'Combustible', 'Estado'].map(h => th(h)).concat(th('Precio', 'r')),
      list.map(v => `<tr>${td(vehicleTitle(v))}${td(v.anio || '—')}${td(fmtKm(v.kilometros) || '—')}${td(v.transmision || '—')}${td(v.combustible || '—')}${td(v.estado)}${td(v.precioVenta ? fmtMoney(v.precioVenta) : '—', 'r')}</tr>`)
    ),
  });

  return (
    <>
      <PageHeader title="Catálogo" subtitle={`${stock.length} vehículo${stock.length === 1 ? '' : 's'} en stock`}
        actions={<>
          <Button onClick={exportExcel} icon={<I.Download size={16} />} disabled={!list.length}>Excel</Button>
          <Button onClick={exportPdf} icon={<I.File size={16} />} disabled={!list.length}>PDF</Button>
          <Button variant="primary" onClick={() => setCreating(true)} icon={<I.Plus size={16} />}>Nuevo vehículo</Button>
        </>} />

      <Card className="mb-4" bodyClassName="card-body stack" style={{ padding: 0 }}>
        <div className="row wrap">
          <SearchInput className="grow" value={fl.q} onChange={v => set('q', v)} placeholder="Buscar por marca, modelo, versión o patente…" />
          <select className="select" style={{ width: 'auto' }} value={fl.marca} onChange={e => set('marca', e.target.value)} aria-label="Marca">
            <option value="">Todas las marcas</option>{marcas.map(m => <option key={m}>{m}</option>)}
          </select>
          <select className="select" style={{ width: 'auto' }} value={sort} onChange={e => setSort(e.target.value)} aria-label="Ordenar">
            {Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <Button onClick={() => setMore(m => !m)} icon={<I.Filter size={15} />}>Filtros{activeFilters ? ` (${activeFilters})` : ''}</Button>
        </div>
        {more && (
          <div className="grid-4">
            <Select label="Estado" value={fl.estado} onChange={e => set('estado', e.target.value)} placeholder="Todos" options={ESTADOS.filter(e => e !== 'Vendido')} />
            <Select label="Condición" value={fl.condicion} onChange={e => set('condicion', e.target.value)} placeholder="Todas" options={CONDICIONES} />
            <Select label="Transmisión" value={fl.transmision} onChange={e => set('transmision', e.target.value)} placeholder="Todas" options={TRANSMISIONES} />
            <Input label="Km máximo" type="number" value={fl.kmMax} onChange={e => set('kmMax', e.target.value)} />
            <Input label="Precio desde" type="number" value={fl.precioMin} onChange={e => set('precioMin', e.target.value)} />
            <Input label="Precio hasta" type="number" value={fl.precioMax} onChange={e => set('precioMax', e.target.value)} />
            <Input label="Año desde" type="number" value={fl.anioMin} onChange={e => set('anioMin', e.target.value)} />
            <Input label="Año hasta" type="number" value={fl.anioMax} onChange={e => set('anioMax', e.target.value)} />
            <div className="span-all"><Button variant="ghost" size="sm" onClick={() => setFl(EMPTY_FILTERS)}>Limpiar filtros</Button></div>
          </div>
        )}
      </Card>

      {list.length ? (
        <>
          <p className="small muted mb-3">{list.length === stock.length ? `Mostrando ${list.length}` : `${list.length} de ${stock.length} vehículos`}</p>
          <div className="vehicle-grid">
            {list.map(v => <VehicleCard key={v.id} v={v} canDelete={isAdmin} onOpen={x => setOpen({ id: x.id })} onEdit={x => setOpen({ id: x.id, edit: true })} onDelete={del} />)}
          </div>
        </>
      ) : (
        <Card>
          {stock.length
            ? <Empty title="Sin resultados" action={<Button onClick={() => setFl(EMPTY_FILTERS)}>Limpiar filtros</Button>}>Ningún vehículo coincide con la búsqueda.</Empty>
            : <Empty icon={<I.Car />} title="Todavía no cargaste vehículos" action={<Button variant="primary" onClick={() => setCreating(true)} icon={<I.Plus size={16} />}>Agregar el primero</Button>}>Cargá tu stock con fotos, costos y estado para empezar.</Empty>}
        </Card>
      )}

      {creating && <VehicleForm onClose={() => setCreating(false)} onSaved={async () => { setCreating(false); await reloadVehicles(); }} />}
      {open && <VehicleDetail vehicleId={open.id} startEditing={open.edit} onClose={() => setOpen(null)} />}
    </>
  );
}
