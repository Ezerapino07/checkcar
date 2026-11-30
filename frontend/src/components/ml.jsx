import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useUi } from '../context/ui';
import { useAuth } from '../context/auth';
import { Alert, Badge, Button, Card, Select } from './ui';
import { I } from './icons';

// Panel de publicación en MercadoLibre dentro del detalle del vehículo
export function MLPublishPanel({ vehicle }) {
  const { confirm, toast } = useUi();
  const { isAdmin } = useAuth();
  const [st, setSt] = useState(null);
  const [pubs, setPubs] = useState([]);
  const [types, setTypes] = useState(null);
  const [lt, setLt] = useState('');
  const [cur, setCur] = useState('ARS');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(null);

  const load = useCallback(async () => {
    try {
      const s = await api.get('/ml/status');
      setSt(s);
      if (s.conectado) setPubs(await api.get(`/ml/publications/${vehicle.id}`));
    } catch (e) { setErr(e.message); }
  }, [vehicle.id]);
  useEffect(() => { load(); }, [load]);

  if (!st || !st.configurado) return null;
  const active = pubs.find(p => p.estado === 'activa' || p.estado === 'pausada');

  const loadTypes = async () => {
    setErr(null); setLoading(true);
    try {
      const t = await api.get('/ml/listing-types');
      setTypes(t);
      if (t[0]) setLt(t[0].id);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  };
  const publish = async () => {
    if (!(await confirm({ title: 'Publicar en MercadoLibre', message: `Se va a crear la publicación (${lt}) con las fotos, título y descripción cargados. Puede tener costo según tu plan de MercadoLibre.`, confirmText: 'Publicar' }))) return;
    setLoading(true); setErr(null);
    try {
      await api.post(`/ml/publish/${vehicle.id}`, { listing_type_id: lt, currency_id: cur });
      setTypes(null);
      toast.success('Publicado en MercadoLibre');
      await load();
    } catch (e) { setErr(e.message); }
    setLoading(false);
  };
  const change = async status => {
    if (status === 'closed' && !(await confirm({ title: 'Finalizar publicación', message: 'La publicación se cierra en MercadoLibre y no se puede reactivar.', confirmText: 'Finalizar', danger: true }))) return;
    setLoading(true); setErr(null);
    try {
      await api.post(`/ml/publications/${active.id}/status`, { status });
      await load();
    } catch (e) { setErr(e.message); }
    setLoading(false);
  };

  return (
    <Card className="flat" bodyClassName="card-body stack">
      <div className="row-between wrap">
        <div className="row bold"><I.Store size={17} /> MercadoLibre</div>
        {!st.conectado ? (
          isAdmin ? <Link className="btn btn-secondary btn-sm" to="/configuracion?tab=integraciones">Conectar cuenta</Link>
            : <span className="small muted">Un administrador tiene que conectar la cuenta.</span>
        ) : active ? (
          <div className="row wrap">
            <Badge tone={active.estado === 'activa' ? 'green' : 'amber'} dot>{active.estado}</Badge>
            {active.permalink && <a className="btn btn-ghost btn-sm" href={active.permalink} target="_blank" rel="noopener noreferrer">Ver aviso <I.External size={14} /></a>}
            {active.estado === 'activa'
              ? <Button size="sm" onClick={() => change('paused')} disabled={loading}>Pausar</Button>
              : <Button size="sm" onClick={() => change('active')} disabled={loading}>Reactivar</Button>}
            <Button size="sm" variant="danger-soft" onClick={() => change('closed')} disabled={loading}>Finalizar</Button>
          </div>
        ) : vehicle.vendido ? (
          <span className="small muted">Vendido · sin publicación activa</span>
        ) : !types ? (
          <Button size="sm" variant="primary" onClick={loadTypes} loading={loading}>Publicar</Button>
        ) : null}
      </div>
      {types && !active && (
        <div className="grid-3" style={{ alignItems: 'end' }}>
          <Select label="Tipo de publicación" value={lt} onChange={e => setLt(e.target.value)}
            options={types.length ? types.map(t => ({ value: t.id, label: t.name || t.id })) : [{ value: '', label: 'Sin tipos disponibles' }]} />
          <Select label="Moneda" value={cur} onChange={e => setCur(e.target.value)} options={['ARS', 'USD']} />
          <div className="row">
            <Button variant="primary" onClick={publish} loading={loading} disabled={!lt}>Confirmar</Button>
            <Button variant="ghost" onClick={() => setTypes(null)}>Cancelar</Button>
          </div>
        </div>
      )}
      {types && cur === 'USD' && <Alert tone="warning">En dólares se publica el precio de venta tal como está cargado, y los cambios de precio no se sincronizan automáticamente.</Alert>}
      {st.conectado && !active && !vehicle.vendido && !types && <p className="small muted">Al cambiar el precio o marcarlo como vendido, la publicación se actualiza sola.</p>}
      {err && <Alert tone="danger">{err}</Alert>}
    </Card>
  );
}

// Tarjeta de conexión de la cuenta (Configuración → Integraciones)
export function MLConnectCard() {
  const { confirm, toast } = useUi();
  const [st, setSt] = useState(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => { api.get('/ml/status').then(setSt).catch(() => setSt({ configurado: false })); }, []);

  const connect = async () => {
    setLoading(true);
    try { window.location.href = (await api.get('/ml/auth-url')).url; }
    catch (e) { toast.error(e.message); setLoading(false); }
  };
  const disconnect = async () => {
    if (!(await confirm({ title: 'Desconectar MercadoLibre', message: 'Las publicaciones existentes no se borran, pero dejarán de sincronizarse.', confirmText: 'Desconectar', danger: true }))) return;
    try { await api.del('/ml/connection'); setSt(s => ({ ...s, conectado: false, nickname: null })); toast.success('Cuenta desconectada'); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <Card title="MercadoLibre" subtitle="Publicá tu stock y obtené precios de mercado reales para el cotizador.">
      {!st ? <span className="spinner" /> : !st.configurado ? (
        <Alert tone="info">La integración no está habilitada en el servidor. Hay que configurar ML_CLIENT_ID, ML_CLIENT_SECRET y ML_REDIRECT_URI.</Alert>
      ) : st.conectado ? (
        <div className="row-between wrap">
          <div className="row"><Badge tone="green" dot>Conectada</Badge><span className="bold">{st.nickname}</span></div>
          <Button variant="danger-soft" onClick={disconnect}>Desconectar</Button>
        </div>
      ) : (
        <div className="row-between wrap">
          <span className="muted small">No hay ninguna cuenta conectada.</span>
          <Button variant="primary" onClick={connect} loading={loading} icon={<I.Link size={16} />}>Conectar cuenta</Button>
        </div>
      )}
    </Card>
  );
}
