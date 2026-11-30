import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { compressPhoto, makeThumb } from '../lib/images';
import { fmtMoney, daysBetween, today } from '../lib/format';
import {
  emptyVehicle, toApiVehicle, profit, TRANSMISIONES, COMBUSTIBLES, CONDICIONES, ESTADOS, PROCEDENCIAS,
  UBICACIONES, ESTADOS_COMP,
} from '../lib/vehicle';
import { useData } from '../context/data';
import { useUi } from '../context/ui';
import { Alert, Badge, Button, Input, Modal, Select, Textarea } from './ui';
import { AIDocLoader, AIDescribeButton } from './ai';
import { I } from './icons';

const MAX_FOTOS = 20;

function PhotoManager({ photos, onChange }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const { toast } = useUi();

  const add = async files => {
    const list = Array.from(files || []).filter(f => f.type.startsWith('image/'));
    if (!list.length) return;
    const room = MAX_FOTOS - photos.length;
    if (room <= 0) { toast.warning(`Máximo ${MAX_FOTOS} fotos por vehículo`); return; }
    setBusy(true);
    try {
      const added = [];
      for (const f of list.slice(0, room)) added.push({ url: await compressPhoto(f) });
      onChange([...photos, ...added]);
      if (list.length > room) toast.warning(`Se agregaron ${room} fotos (máximo ${MAX_FOTOS})`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    const next = [...photos];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="photo-grid">
      {photos.map((p, i) => (
        <div key={p.id || p.url.slice(-40) + i} className="photo-tile">
          <img src={p.url} alt={`Foto ${i + 1}`} loading="lazy" />
          {i === 0 && <span className="cover"><Badge tone="blue" className="badge-solid">Portada</Badge></span>}
          <div className="photo-actions">
            {i > 0 && <button type="button" onClick={() => move(i, -1)} aria-label="Mover a la izquierda"><I.ChevronLeft size={14} /></button>}
            {i < photos.length - 1 && <button type="button" onClick={() => move(i, 1)} aria-label="Mover a la derecha"><I.ChevronRight size={14} /></button>}
            <button type="button" onClick={() => onChange(photos.filter((_, k) => k !== i))} aria-label="Quitar foto"><I.Trash size={13} /></button>
          </div>
        </div>
      ))}
      {photos.length < MAX_FOTOS && (
        <button type="button" className={`photo-add${drag ? ' drag' : ''}`} onClick={() => ref.current?.click()} disabled={busy}
          onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}>
          {busy ? <span className="spinner" /> : <I.Camera />}
          {busy ? 'Procesando…' : 'Agregar fotos'}
        </button>
      )}
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

function ListEditor({ items, onChange, render, empty, addLabel, blank }) {
  return (
    <div className="stack-sm">
      {items.length === 0 && <p className="small faint">{empty}</p>}
      {items.map((it, i) => (
        <div key={i} className="row">
          {render(it, v => onChange(items.map((x, k) => (k === i ? { ...x, ...v } : x))))}
          <Button variant="ghost" size="sm" onClick={() => onChange(items.filter((_, k) => k !== i))} aria-label="Quitar" icon={<I.Trash size={15} />} />
        </div>
      ))}
      <div><Button size="sm" onClick={() => onChange([...items, blank()])} icon={<I.Plus size={15} />}>{addLabel}</Button></div>
    </div>
  );
}

export default function VehicleForm({ vehicle, onClose, onSaved }) {
  const { marcas, addMarca, clients } = useData();
  const { toast } = useUi();
  const [f, setF] = useState(() => (vehicle ? { ...vehicle } : emptyVehicle()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const set = (k, v) => { setF(o => ({ ...o, [k]: v })); setErrors(e => ({ ...e, [k]: null })); };

  const save = async () => {
    const errs = {};
    if (!f.marca && !f.titulo) errs.marca = 'Indicá la marca';
    if (f.anio && (f.anio < 1900 || f.anio > new Date().getFullYear() + 2)) errs.anio = 'Año inválido';
    if (f.kilometros && Number(f.kilometros) < 0) errs.kilometros = 'No puede ser negativo';
    if (f.precioMinimo && f.precioVenta && Number(f.precioMinimo) > Number(f.precioVenta)) errs.precioMinimo = 'Es mayor que el precio de venta';
    setErrors(errs);
    if (Object.keys(errs).length) { setError('Revisá los campos marcados'); return; }

    setSaving(true); setError(null);
    try {
      let thumb = f.thumb;
      const cover = f.fotos[0];
      if (cover && (!cover.id || !thumb || thumb.length > 150000 || cover.id !== vehicle?.fotos?.[0]?.id)) thumb = await makeThumb(cover.url);
      if (!cover) thumb = null;
      const body = toApiVehicle({ ...f, thumb });
      if (f.id) await api.put(`/vehicles/${f.id}`, body);
      else await api.post('/vehicles', body);
      toast.success(f.id ? 'Vehículo actualizado' : 'Vehículo agregado');
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const fromDocument = d => {
    setF(o => {
      const n = { ...o };
      const map = { marca: 'marca', modelo: 'modelo', version: 'version', anio: 'anio', patente: 'patente', chasis: 'chasis', nro_motor: 'nroMotor', combustible: 'combustible' };
      for (const [k, t] of Object.entries(map)) if (d[k]) n[t] = String(d[k]);
      if (d.marca_motor && !o.motor) n.motor = d.marca_motor;
      return n;
    });
    if (d.marca && !marcas.includes(d.marca)) addMarca(d.marca);
  };

  const [nuevaMarca, setNuevaMarca] = useState(null);
  const p = profit(f);
  const dias = f.fechaIngreso ? daysBetween(f.fechaIngreso, f.fechaVenta || today()) : null;
  const sold = f.estado === 'Vendido';

  return (
    <Modal title={f.id ? 'Editar vehículo' : 'Nuevo vehículo'} onClose={onClose} width={900} closeOnBackdrop={false}
      footer={<><Button onClick={onClose} disabled={saving}>Cancelar</Button><Button variant="primary" onClick={save} loading={saving}>{f.id ? 'Guardar cambios' : 'Agregar vehículo'}</Button></>}>
      <div className="stack">
        {error && <Alert tone="danger">{error}</Alert>}
        <AIDocLoader onData={fromDocument} />

        <div className="section-title">Datos del vehículo</div>
        <div className="grid-3">
          <div className="field">
            {nuevaMarca === null ? (
              <>
                <Select label="Marca" required value={f.marca} onChange={e => set('marca', e.target.value)} placeholder="Seleccionar…" options={marcas} error={errors.marca} />
                <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => setNuevaMarca('')}>+ Otra marca</button>
              </>
            ) : (
              <>
                <Input label="Nueva marca" value={nuevaMarca} onChange={e => setNuevaMarca(e.target.value)} autoFocus maxLength={100} />
                <div className="row">
                  <Button size="sm" variant="primary" onClick={() => { if (nuevaMarca.trim()) { addMarca(nuevaMarca.trim()); set('marca', nuevaMarca.trim()); } setNuevaMarca(null); }}>Usar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setNuevaMarca(null)}>Cancelar</Button>
                </div>
              </>
            )}
          </div>
          <Input label="Modelo" value={f.modelo} onChange={e => set('modelo', e.target.value)} maxLength={100} />
          <Input label="Versión" value={f.version} onChange={e => set('version', e.target.value)} maxLength={100} placeholder="Ej: 1.8 XEi CVT" />
          <Input label="Año" type="number" inputMode="numeric" value={f.anio} onChange={e => set('anio', e.target.value)} error={errors.anio} />
          <Input label="Kilómetros" type="number" inputMode="numeric" min="0" value={f.kilometros} onChange={e => set('kilometros', e.target.value)} error={errors.kilometros} suffix="km" />
          <Select label="Condición" value={f.condicion} onChange={e => set('condicion', e.target.value)} options={CONDICIONES} />
          <Select label="Transmisión" value={f.transmision} onChange={e => set('transmision', e.target.value)} options={TRANSMISIONES} />
          <Select label="Combustible" value={f.combustible} onChange={e => set('combustible', e.target.value)} placeholder="Seleccionar…" options={COMBUSTIBLES} />
          <Input label="Puertas" type="number" min="1" max="9" value={f.puertas} onChange={e => set('puertas', e.target.value)} />
          <Input label="Motor" value={f.motor} onChange={e => set('motor', e.target.value)} placeholder="Ej: 1.8 16v" maxLength={100} />
          <Input label="Patente" value={f.patente} onChange={e => set('patente', e.target.value.toUpperCase())} maxLength={10} placeholder="AB123CD" />
          <Input label="N° de chasis" value={f.chasis} onChange={e => set('chasis', e.target.value.toUpperCase())} maxLength={100} />
          <Input label="N° de motor" value={f.nroMotor} onChange={e => set('nroMotor', e.target.value.toUpperCase())} maxLength={100} />
        </div>

        <div className="row-between mt-4">
          <div className="section-title" style={{ margin: 0 }}>Aviso</div>
          <AIDescribeButton vehicle={f} onResult={r => setF(o => ({ ...o, titulo: r.titulo || o.titulo, descripcion: r.descripcion || o.descripcion }))} />
        </div>
        <Input label="Título del aviso" value={f.titulo} onChange={e => set('titulo', e.target.value)} maxLength={255}
          placeholder="Ej: Toyota Corolla 1.8 XEi CVT 2020" hint={f.titulo.length > 60 ? `MercadoLibre usa hasta 60 caracteres (tenés ${f.titulo.length})` : 'Si lo dejás vacío se usa marca, modelo y versión'} />
        <Textarea label="Descripción" rows={5} value={f.descripcion} onChange={e => set('descripcion', e.target.value)} maxLength={10000} />

        <div className="section-title mt-4">Fotos <span className="faint" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>({f.fotos.length}/{MAX_FOTOS} · la primera es la portada)</span></div>
        <PhotoManager photos={f.fotos} onChange={v => set('fotos', v)} />

        <div className="section-title mt-4">Estado y ubicación</div>
        <div className="grid-3">
          <Select label="Estado" value={f.estado} onChange={e => { set('estado', e.target.value); set('vendido', e.target.value === 'Vendido'); if (e.target.value === 'Vendido' && !f.fechaVenta) set('fechaVenta', today()); }} options={ESTADOS} />
          <Select label="Procedencia" value={f.procedencia} onChange={e => set('procedencia', e.target.value)} options={PROCEDENCIAS} />
          <Input label="Ubicación" value={f.ubicacion} onChange={e => set('ubicacion', e.target.value)} list="ubicaciones" maxLength={100} />
          <datalist id="ubicaciones">{UBICACIONES.map(u => <option key={u} value={u} />)}</datalist>
          <Input label="Fecha de ingreso" type="date" value={f.fechaIngreso} onChange={e => set('fechaIngreso', e.target.value)} />
          {sold && <Input label="Fecha de venta" type="date" value={f.fechaVenta} onChange={e => set('fechaVenta', e.target.value)} />}
          <div className="field"><span className="field-label">Días en stock</span><div className="input" style={{ display: 'flex', alignItems: 'center', background: 'var(--surface-2)' }}>{dias !== null ? `${dias} días` : '—'}</div></div>
        </div>
        {sold && (
          <div className="grid-2">
            <Input label="Vendedor" value={f.vendedor} onChange={e => set('vendedor', e.target.value)} maxLength={255} placeholder="Nombre y apellido" />
            <Select label="Cliente comprador" value={f.clienteVentaId} onChange={e => set('clienteVentaId', e.target.value)} placeholder="Sin asignar"
              options={clients.map(c => ({ value: String(c.id), label: `${c.nombre}${c.dni ? ` · DNI ${c.dni}` : ''}` }))} />
          </div>
        )}

        <div className="section-title mt-4">Estado de componentes</div>
        <div className="grid-4">
          {[['estadoCubiertas', 'Cubiertas'], ['estadoPintura', 'Pintura'], ['estadoMotor', 'Motor'], ['estadoInterior', 'Interior']].map(([k, l]) => (
            <Select key={k} label={l} value={f[k]} onChange={e => set(k, e.target.value)} options={ESTADOS_COMP} />
          ))}
        </div>

        <div className="section-title mt-4">Precios y costos</div>
        <div className="grid-3">
          <Input label="Precio de compra" type="number" min="0" value={f.precioCompra} onChange={e => set('precioCompra', e.target.value)} suffix="$" />
          <Input label="Precio de venta" type="number" min="0" value={f.precioVenta} onChange={e => set('precioVenta', e.target.value)} suffix="$" />
          <Input label="Precio mínimo" type="number" min="0" value={f.precioMinimo} onChange={e => set('precioMinimo', e.target.value)} suffix="$" error={errors.precioMinimo} />
        </div>
        <div className="field">
          <span className="field-label">Gastos (service, gestoría, reparaciones…)</span>
          <ListEditor items={f.gastos} onChange={v => set('gastos', v)} addLabel="Agregar gasto" empty="Sin gastos cargados." blank={() => ({ descripcion: '', monto: '' })}
            render={(g, upd) => <>
              <input className="input grow" placeholder="Descripción" value={g.descripcion} onChange={e => upd({ descripcion: e.target.value })} maxLength={255} />
              <input className="input" style={{ width: 140 }} type="number" placeholder="Monto $" value={g.monto} onChange={e => upd({ monto: e.target.value })} />
            </>} />
        </div>
        {(f.precioCompra || f.precioVenta) && (
          <div className="money-grid">
            <div className="money"><div className="label">Inversión total</div><div className="value">{fmtMoney(p.inversion)}</div></div>
            <div className="money"><div className="label">Ganancia estimada</div><div className={`value ${p.ganancia >= 0 ? 'text-success' : 'text-danger'}`}>{fmtMoney(p.ganancia)}</div></div>
            <div className="money"><div className="label">Margen</div><div className={`value ${p.ganancia >= 0 ? 'text-success' : 'text-danger'}`}>{p.pct.toFixed(1)}%</div></div>
          </div>
        )}

        <div className="section-title mt-4">Historial</div>
        <ListEditor items={f.historial} onChange={v => set('historial', v)} addLabel="Agregar registro" empty="Sin registros." blank={() => ({ fecha: today(), detalle: '' })}
          render={(h, upd) => <>
            <input className="input" style={{ width: 160 }} type="date" value={h.fecha} onChange={e => upd({ fecha: e.target.value })} />
            <input className="input grow" placeholder="Ej: Service de 60.000 km" value={h.detalle} onChange={e => upd({ detalle: e.target.value })} maxLength={2000} />
          </>} />

        <Textarea label="Anotaciones internas" value={f.anotaciones} onChange={e => set('anotaciones', e.target.value)} placeholder="Solo las ve el equipo del concesionario" maxLength={10000} />
      </div>
    </Modal>
  );
}
