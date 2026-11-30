import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useData } from '../../context/data';
import { fmtMoney, parseNum } from '../../lib/format';
import { Alert, Button, Card, Input, PageHeader, Select } from '../../components/ui';
import { I } from '../../components/icons';

const anioActual = new Date().getFullYear();
const ANIOS = Array.from({ length: anioActual - 1979 }, (_, i) => String(anioActual + 1 - i));

export default function Quoter() {
  const { marcas } = useData();
  const [f, setF] = useState({ marca: '', modelo: '', anio: '', version: '' });
  const [mercado, setMercado] = useState('');
  const [descMin, setDescMin] = useState(10);
  const [descMax, setDescMax] = useState(25);
  const [ml, setMl] = useState({ status: 'idle' });
  const [mlEnabled, setMlEnabled] = useState(false);
  const set = (k, v) => { setF(o => ({ ...o, [k]: v })); setMl({ status: 'idle' }); };

  useEffect(() => { api.get('/ml/status').then(s => setMlEnabled(s.configurado && s.conectado)).catch(() => {}); }, []);

  const ready = f.marca && f.modelo && f.anio;
  const buscar = async () => {
    setMl({ status: 'loading' });
    try {
      const qs = new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
      const d = await api.get(`/ml/cotizar?${qs}`);
      setMl({ status: 'ok', data: d });
      if (d.monedas?.ARS) setMercado(String(d.monedas.ARS.mediana));
    } catch (e) { setMl({ status: 'error', message: e.message }); }
  };
  const abrirML = () => {
    const q = [f.marca, f.modelo, f.version, f.anio].filter(Boolean).join(' ').trim().replace(/\s+/g, '-').toLowerCase();
    window.open(`https://listado.mercadolibre.com.ar/autos-camionetas/${encodeURIComponent(q)}`, '_blank', 'noopener,noreferrer');
  };

  const base = parseNum(mercado);
  const max = Math.round(base * (1 - descMin / 100));
  const min = Math.round(base * (1 - descMax / 100));
  const monedas = ml.data?.monedas || {};

  return (
    <>
      <PageHeader title="Cotizador de usados" subtitle="Calculá cuánto ofrecer por un auto a partir de su precio de mercado." />
      <div className="grid-2" style={{ alignItems: 'start', gap: 20 }}>
        <div className="stack-lg">
          <Card title="1. Vehículo a cotizar">
            <div className="grid-2">
              <Select label="Marca" value={f.marca} onChange={e => set('marca', e.target.value)} placeholder="Seleccionar…" options={marcas} />
              <Input label="Modelo" value={f.modelo} onChange={e => set('modelo', e.target.value)} placeholder="Ej: Corolla" />
              <Select label="Año" value={f.anio} onChange={e => set('anio', e.target.value)} placeholder="Seleccionar…" options={ANIOS} />
              <Input label="Versión (opcional)" value={f.version} onChange={e => set('version', e.target.value)} placeholder="Ej: 1.8 XEi" />
            </div>
          </Card>
          <Card title="2. Precio de mercado">
            <div className="stack">
              {mlEnabled && <Button variant="primary" onClick={buscar} disabled={!ready} loading={ml.status === 'loading'} icon={<I.Search size={16} />}>Buscar precios reales en MercadoLibre</Button>}
              <Button onClick={abrirML} disabled={!ready} icon={<I.External size={16} />}>Ver publicaciones en MercadoLibre</Button>
              {!mlEnabled && <p className="tiny faint">Conectando la cuenta de MercadoLibre (Configuración → Integraciones) el precio de mercado se calcula solo.</p>}
              {ml.status === 'error' && <Alert tone="warning">{ml.message} Podés cargar el precio a mano.</Alert>}
              {ml.status === 'ok' && !Object.keys(monedas).length && <Alert tone="info">No se encontraron publicaciones comparables. Cargá el precio a mano.</Alert>}
              {Object.entries(monedas).map(([cur, r]) => (
                <div key={cur} className="card flat card-body stack-sm">
                  <div className="row-between"><b>{r.cantidad} publicaciones en {cur}</b><span className="bold num">{cur === 'ARS' ? fmtMoney(r.mediana) : `US$ ${r.mediana.toLocaleString('es-AR')}`}</span></div>
                  <span className="tiny muted">Mediana · rango {r.min.toLocaleString('es-AR')} – {r.max.toLocaleString('es-AR')}</span>
                  {r.muestra.map((m, i) => (
                    <a key={i} href={m.link} target="_blank" rel="noopener noreferrer" className="small truncate">{m.precio.toLocaleString('es-AR')} {cur} · {m.km || 's/km'} · {m.titulo}</a>
                  ))}
                </div>
              ))}
              <Input label="Precio de mercado de referencia" type="number" min="0" suffix="$" value={mercado} onChange={e => setMercado(e.target.value)} className="mt-2" />
            </div>
          </Card>
        </div>
        <Card title="3. Rango de oferta" className="sticky-desktop" style={{ position: 'sticky', top: 'calc(var(--topbar-h) + 16px)' }}>
          {!base ? <div className="empty"><div className="empty-icon"><I.Tag /></div>Ingresá el precio de mercado para ver el rango de compra.</div> : (
            <div className="stack">
              <div className="hero-number">
                <div className="tiny bold faint" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>Ofrecer entre</div>
                <div className="value" style={{ fontSize: 30 }}>{fmtMoney(min)}</div>
                <div className="muted">y</div>
                <div className="value" style={{ fontSize: 30 }}>{fmtMoney(max)}</div>
              </div>
              <div className="grid-2">
                <Input label="Descuento mínimo" type="number" min="0" max="90" suffix="%" value={descMin} onChange={e => setDescMin(Math.min(Number(e.target.value) || 0, descMax))} />
                <Input label="Descuento máximo" type="number" min="0" max="90" suffix="%" value={descMax} onChange={e => setDescMax(Math.max(Number(e.target.value) || 0, descMin))} />
              </div>
              <Alert tone="warning">Valor estimativo, entre un {descMin}% y un {descMax}% por debajo del mercado. Sujeto a inspección, documentación y estado real del vehículo.</Alert>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
