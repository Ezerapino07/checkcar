import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { fromApiVehicle, profit, vehicleTitle, ESTADO_TONE, COMP_TONE, daysInStock } from '../lib/vehicle';
import { fmtDate, fmtKm, fmtMoney } from '../lib/format';
import { useData } from '../context/data';
import { Alert, Badge, Button, Modal, PageLoading } from './ui';
import { AIPricePanel } from './ai';
import { MLPublishPanel } from './ml';
import VehicleForm from './VehicleForm';
import { I } from './icons';

function Gallery({ photos }) {
  const [i, setI] = useState(0);
  if (!photos.length) return null;
  const go = d => setI(x => (x + d + photos.length) % photos.length);
  return (
    <div>
      <div className="gallery">
        <img src={photos[i].url} alt={`Foto ${i + 1}`} />
        {photos.length > 1 && <>
          <button className="gallery-nav" style={{ left: 10 }} onClick={() => go(-1)} aria-label="Foto anterior"><I.ChevronLeft /></button>
          <button className="gallery-nav" style={{ right: 10 }} onClick={() => go(1)} aria-label="Foto siguiente"><I.ChevronRight /></button>
          <span className="gallery-count"><Badge className="badge-solid">{i + 1} / {photos.length}</Badge></span>
        </>}
      </div>
      {photos.length > 1 && (
        <div className="thumbs">
          {photos.map((p, k) => <button key={p.id || k} className={k === i ? 'active' : ''} onClick={() => setI(k)} aria-label={`Ver foto ${k + 1}`}><img src={p.url} alt="" loading="lazy" /></button>)}
        </div>
      )}
    </div>
  );
}

// Detalle de un vehículo: carga la versión completa (todas las fotos) desde la API
export default function VehicleDetail({ vehicleId, onClose, startEditing = false }) {
  const { reloadVehicles, clients } = useData();
  const [v, setV] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(startEditing);

  const load = () => api.get(`/vehicles/${vehicleId}`).then(d => setV(fromApiVehicle(d))).catch(e => setError(e.message));
  useEffect(() => { load(); }, [vehicleId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Modal title="Vehículo" onClose={onClose} width={520}><Alert tone="danger">{error}</Alert></Modal>;
  if (!v) return <Modal title="Cargando…" onClose={onClose} width={520}><PageLoading /></Modal>;
  if (editing) {
    return <VehicleForm vehicle={v} onClose={() => (startEditing ? onClose() : setEditing(false))}
      onSaved={async () => { await reloadVehicles(); if (startEditing) onClose(); else { setEditing(false); load(); } }} />;
  }

  const p = profit(v);
  const dias = daysInStock(v);
  const cliente = clients.find(c => String(c.id) === v.clienteVentaId);
  const datos = [
    ['Marca', v.marca], ['Modelo', v.modelo], ['Versión', v.version], ['Año', v.anio], ['Kilómetros', fmtKm(v.kilometros)],
    ['Combustible', v.combustible], ['Transmisión', v.transmision], ['Puertas', v.puertas], ['Motor', v.motor],
    ['Patente', v.patente], ['Chasis', v.chasis], ['N° de motor', v.nroMotor], ['Procedencia', v.procedencia],
    ['Ubicación', v.ubicacion], ['Ingreso', v.fechaIngreso && fmtDate(v.fechaIngreso)], ['Venta', v.fechaVenta && fmtDate(v.fechaVenta)],
    ['Días en stock', dias !== null && `${dias} días`], ['Vendedor', v.vendedor], ['Comprador', cliente?.nombre],
  ].filter(([, val]) => val);

  return (
    <Modal title={vehicleTitle(v)} onClose={onClose} width={920}
      footer={<><Button onClick={onClose}>Cerrar</Button><Button variant="primary" onClick={() => setEditing(true)} icon={<I.Edit size={16} />}>Editar</Button></>}>
      <div className="stack-lg">
        <div className="row wrap">
          <Badge tone={ESTADO_TONE[v.estado]} dot>{v.estado}</Badge>
          <Badge tone={v.condicion === '0km' ? 'purple' : 'gray'}>{v.condicion}</Badge>
          {v.precioVenta && <span className="vcard-price" style={{ marginLeft: 'auto' }}>{fmtMoney(v.precioVenta)}</span>}
        </div>
        <Gallery photos={v.fotos} />
        <dl className="kv" style={{ margin: 0 }}>{datos.map(([l, val]) => <div key={l}><dt>{l}</dt><dd>{val}</dd></div>)}</dl>

        <div>
          <div className="section-title">Estado de componentes</div>
          <div className="cond-grid">
            {[['Cubiertas', v.estadoCubiertas], ['Pintura', v.estadoPintura], ['Motor', v.estadoMotor], ['Interior', v.estadoInterior]].map(([l, e]) => (
              <div key={l} className="cond"><div className="tiny faint bold">{l}</div><Badge tone={COMP_TONE[e]} className="mt-1">{e}</Badge></div>
            ))}
          </div>
        </div>

        {(v.precioCompra || v.precioVenta) && (
          <div>
            <div className="section-title">Rentabilidad</div>
            <div className="money-grid">
              <div className="money"><div className="label">Compra</div><div className="value">{fmtMoney(v.precioCompra)}</div></div>
              <div className="money"><div className="label">Gastos</div><div className="value text-warning">{fmtMoney(p.gastos)}</div></div>
              <div className="money"><div className="label">Venta</div><div className="value">{fmtMoney(v.precioVenta)}</div></div>
              <div className="money"><div className="label">Mínimo</div><div className="value">{fmtMoney(v.precioMinimo)}</div></div>
              <div className="money"><div className="label">Ganancia</div><div className={`value ${p.ganancia >= 0 ? 'text-success' : 'text-danger'}`}>{fmtMoney(p.ganancia)} <span className="small">({p.pct.toFixed(1)}%)</span></div></div>
            </div>
          </div>
        )}

        {!v.vendido && <AIPricePanel vehicleId={v.id} />}
        <MLPublishPanel vehicle={v} />

        {v.descripcion && <div><div className="section-title">Descripción</div><p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{v.descripcion}</p></div>}
        {v.gastos.length > 0 && (
          <div>
            <div className="section-title">Gastos</div>
            <div className="card flat" style={{ overflow: 'hidden' }}>
              <table className="table"><tbody>{v.gastos.map((g, i) => <tr key={i}><td>{g.descripcion || '—'}</td><td className="num">{fmtMoney(g.monto)}</td></tr>)}</tbody></table>
            </div>
          </div>
        )}
        {v.historial.length > 0 && (
          <div>
            <div className="section-title">Historial</div>
            <div className="timeline">
              {[...v.historial].sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).map((h, i) => (
                <div key={i}><div className="tiny bold text-primary">{fmtDate(h.fecha)}</div><div className="small">{h.detalle}</div></div>
              ))}
            </div>
          </div>
        )}
        {v.anotaciones && <Alert tone="warning" icon={I.File}><b>Anotaciones internas:</b> <span style={{ whiteSpace: 'pre-wrap' }}>{v.anotaciones}</span></Alert>}
      </div>
    </Modal>
  );
}
