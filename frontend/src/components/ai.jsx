import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { prepareDocument } from '../lib/images';
import { fmtMoney } from '../lib/format';
import { toApiVehicle } from '../lib/vehicle';
import { useUi } from '../context/ui';
import { Alert, Badge, Button, Card } from './ui';
import { I } from './icons';

// Carga de datos desde la cédula o el título del automotor
export function AIDocLoader({ onData }) {
  const ref = useRef(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);

  const pick = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLoading(true); setMsg(null);
    try {
      const d = await api.post('/ai/extract-document', { file: await prepareDocument(file) });
      onData(d);
      setMsg({ tone: 'success', text: `Completamos los datos desde ${d.tipo_documento || 'el documento'}. Revisalos antes de guardar.${d.observaciones ? ` Observaciones: ${d.observaciones}` : ''}` });
    } catch (err) {
      setMsg({ tone: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="alert alert-purple" style={{ flexDirection: 'column', gap: 8 }}>
      <div className="row-between wrap">
        <div className="row"><I.Sparkles size={17} /> <span>Subí una foto o PDF de la <b>cédula o el título</b> y la IA completa marca, modelo, año, patente, chasis y motor.</span></div>
        <Button size="sm" variant="secondary" onClick={() => ref.current?.click()} loading={loading} icon={<I.Upload size={15} />}>
          {loading ? 'Leyendo…' : 'Subir documento'}
        </Button>
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <input ref={ref} type="file" accept="image/*,application/pdf" onChange={pick} hidden />
    </div>
  );
}

// Genera título y descripción del aviso a partir del formulario
export function AIDescribeButton({ vehicle, onResult }) {
  const { confirm, toast } = useUi();
  const [loading, setLoading] = useState(false);
  const go = async () => {
    if (!vehicle.marca || !vehicle.modelo) { toast.warning('Completá al menos marca y modelo'); return; }
    if (vehicle.descripcion && !(await confirm({ title: 'Reemplazar descripción', message: 'La IA va a reemplazar el título y la descripción actuales. ¿Continuar?', confirmText: 'Reemplazar' }))) return;
    setLoading(true);
    try {
      const { fotos, gastos, historial, thumb, ...datos } = toApiVehicle(vehicle);
      onResult(await api.post('/ai/description', { vehiculo: datos }));
      toast.success('Listo: revisá el texto generado');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };
  return <Button size="sm" variant="ai" onClick={go} loading={loading} icon={<I.Sparkles size={15} />}>{loading ? 'Escribiendo…' : 'Escribir con IA'}</Button>;
}

// Sugerencia de precio de venta y mínimo
export function AIPricePanel({ vehicleId }) {
  const [loading, setLoading] = useState(false);
  const [r, setR] = useState(null);
  const [err, setErr] = useState(null);
  const go = async () => {
    setLoading(true); setErr(null);
    try { setR(await api.post(`/ai/price/${vehicleId}`)); } catch (e) { setErr(e.message); }
    setLoading(false);
  };
  const tone = { alta: 'green', media: 'amber', baja: 'red' };
  return (
    <Card className="tinted-purple flat" bodyClassName="card-body stack">
      <div className="row-between wrap">
        <div className="row bold" style={{ color: 'var(--purple-text)' }}><I.Sparkles size={17} /> Precio sugerido por IA</div>
        <Button size="sm" variant="secondary" onClick={go} loading={loading}>{r ? 'Recalcular' : 'Sugerir precio'}</Button>
      </div>
      {!r && !err && !loading && <p className="small muted">Analiza costos, días en stock, tus ventas anteriores y precios de MercadoLibre (si está conectado).</p>}
      {err && <Alert tone="danger">{err}</Alert>}
      {r && (
        <>
          <div className="money-grid">
            <div className="money"><div className="label">Publicar a</div><div className="value">{fmtMoney(r.precio_sugerido)}</div></div>
            <div className="money"><div className="label">Precio mínimo</div><div className="value">{fmtMoney(r.precio_minimo)}</div></div>
            <div className="money"><div className="label">Confianza</div><div className="value"><Badge tone={tone[r.confianza]}>{r.confianza}</Badge></div></div>
          </div>
          <p className="small">{r.resumen}</p>
          <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>{(r.fundamentos || []).map((f, i) => <li key={i}>{f}</li>)}</ul>
          {r.alertas?.length > 0 && <Alert tone="warning"><ul style={{ margin: 0, paddingLeft: 16 }}>{r.alertas.map((a, i) => <li key={i}>{a}</li>)}</ul></Alert>}
          <p className="tiny faint">Es una sugerencia orientativa: revisala antes de cambiar el precio.</p>
        </>
      )}
    </Card>
  );
}
