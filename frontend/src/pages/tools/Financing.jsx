import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/auth';
import { useData } from '../../context/data';
import { simulate } from '../../lib/finance';
import { fmtMoney, fmtPct, fmtKm, parseNum, escapeHtml } from '../../lib/format';
import { vehicleTitle } from '../../lib/vehicle';
import { printDocument, td, th, table } from '../../lib/print';
import { Alert, Badge, Button, Card, Input, PageHeader, Segmented, Switch } from '../../components/ui';
import { I } from '../../components/icons';

const CUOTAS = [6, 12, 18, 24, 36, 48, 60, 72];

// Formulario inicial a partir de los valores predeterminados del concesionario
const fromDefaults = fin => ({
  tna: fin.tna ?? '',
  cuotas: String(fin.cuotas || 12),
  anticipoPct: String(fin.anticipo_pct ?? 0),
  quebrantoPct: String(fin.quebranto_pct ?? 0),
  prendaPct: String(fin.prenda_pct ?? 0),
  prendaIncluida: Boolean(fin.prenda_incluida),
  gastosOtorgamiento: String(fin.gastos_otorgamiento ?? 0),
  gastoMensual: String(fin.gasto_mensual ?? 0),
  ivaIntereses: Boolean(fin.iva_intereses),
});

export default function Financing() {
  const { tenant, isAdmin } = useAuth();
  const { stock } = useData();
  const fin = tenant.finance || {};
  const [mode, setMode] = useState(stock.length ? 'catalogo' : 'manual');
  const [vehicleId, setVehicleId] = useState('');
  const [manual, setManual] = useState({ descripcion: '', precio: '' });
  const [cliente, setCliente] = useState('');
  const [anticipoMonto, setAnticipoMonto] = useState(null); // null = se calcula con el %
  const [f, setF] = useState(() => fromDefaults(fin));
  const [showPlan, setShowPlan] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));

  const vehicle = stock.find(v => String(v.id) === vehicleId);
  const precio = mode === 'catalogo' ? Number(vehicle?.precioVenta) || 0 : parseNum(manual.precio);
  const anticipo = anticipoMonto !== null ? parseNum(anticipoMonto) : Math.round(precio * (parseNum(f.anticipoPct) / 100));
  const changed = JSON.stringify(f) !== JSON.stringify(fromDefaults(fin));

  const r = useMemo(() => simulate({
    precio, anticipo, cuotas: parseNum(f.cuotas), tna: f.tna === '' ? NaN : parseNum(f.tna),
    quebrantoPct: parseNum(f.quebrantoPct), prendaPct: parseNum(f.prendaPct), prendaIncluida: f.prendaIncluida,
    gastosOtorgamiento: parseNum(f.gastosOtorgamiento), gastoMensual: parseNum(f.gastoMensual), ivaIntereses: f.ivaIntereses,
  }), [precio, anticipo, f]);

  const anticipoError = anticipo > precio && precio > 0 ? 'El anticipo supera el precio' : null;
  const vehiculoTxt = mode === 'catalogo' ? (vehicle ? vehicleTitle(vehicle) : '') : manual.descripcion;
  const variable = r && Math.abs(r.cuotaInicial - r.cuotaFinal) > 1;

  const pdf = () => {
    if (!r) return;
    const kv = rows => `<table class="kv"><tbody>${rows.filter(Boolean).map(([l, v, cls]) => `<tr class="${cls || ''}"><td>${escapeHtml(l)}</td><td>${escapeHtml(v)}</td></tr>`).join('')}</tbody></table>`;
    const det = vehicle ? [vehicle.anio, fmtKm(vehicle.kilometros), vehicle.combustible, vehicle.transmision].filter(Boolean).join(' · ') : '';
    printDocument({
      tenant, title: 'Simulación de financiación',
      subtitle: [cliente && `Cliente: ${cliente}`, fin.entidad && `Entidad: ${fin.entidad}`].filter(Boolean).join(' · '),
      body: `
        <div class="grid2"><div>
          <h2>Vehículo</h2>${kv([['Vehículo', vehiculoTxt || '—'], det && ['Detalle', det], vehicle?.patente && ['Patente', vehicle.patente], ['Precio de venta', fmtMoney(precio)]])}
          <h2>Condiciones</h2>${kv([
            ['Anticipo', fmtMoney(anticipo)], ['Monto a financiar', fmtMoney(r.neto)],
            r.quebranto > 0 && [`Quebranto (${f.quebrantoPct}%)`, fmtMoney(r.quebranto)],
            r.prenda > 0 && [`Prenda (${f.prendaPct}%)`, fmtMoney(r.prenda)],
            r.gastosOtorgamiento > 0 && ['Gastos de otorgamiento', fmtMoney(r.gastosOtorgamiento)],
            ['Capital total del crédito', fmtMoney(r.capital)], ['Plazo', `${r.plan.length} cuotas mensuales`],
            ['Sistema de amortización', 'Francés'],
          ])}
        </div><div>
          <h2>Resultado</h2>${kv([
            [variable ? 'Primera cuota' : 'Cuota mensual', fmtMoney(r.cuotaInicial), 'big'],
            variable && ['Última cuota', fmtMoney(r.cuotaFinal)],
            ['TNA', fmtPct(parseNum(f.tna))], ['TEA', fmtPct(r.tea)],
            ['CFTNA (con IVA)', fmtPct(r.cftna)], ['CFTEA (con IVA)', fmtPct(r.cftea)],
            fin.cft_informado && ['CFTNA informado por la entidad', fmtPct(Number(fin.cft_informado))],
            ['Total de intereses', fmtMoney(r.totInteres)], r.totIva > 0 && ['IVA sobre intereses', fmtMoney(r.totIva)],
            r.totGastos > 0 && ['Gastos mensuales', fmtMoney(r.totGastos)],
            ['Total en cuotas', fmtMoney(r.totCuotas)], ['Total a pagar (anticipo + cuotas)', fmtMoney(r.totalAPagar), 'total'],
          ])}
        </div></div>
        <h2>Cronograma de pagos</h2>
        ${table([th('N°'), th('Capital', 'r'), th('Interés', 'r'), ...(r.totIva ? [th('IVA', 'r')] : []), ...(r.totGastos ? [th('Gastos', 'r')] : []), th('Cuota', 'r'), th('Saldo', 'r')],
          r.plan.map(p => `<tr>${td(p.k)}${td(fmtMoney(p.amortizacion), 'r')}${td(fmtMoney(p.interes), 'r')}${r.totIva ? td(fmtMoney(p.iva), 'r') : ''}${r.totGastos ? td(fmtMoney(p.gasto), 'r') : ''}${td(fmtMoney(p.cuota), 'r')}${td(fmtMoney(p.saldo), 'r')}</tr>`))}
        <div class="note">Simulación de carácter informativo, no constituye una oferta de crédito. Las condiciones finales dependen de la aprobación crediticia, de la entidad otorgante y de la normativa vigente del BCRA. CFT calculado como tasa interna de retorno del flujo de pagos del cliente, incluyendo intereses, quebranto, prenda, gastos e IVA.</div>`,
    });
  };

  return (
    <>
      <PageHeader title="Simulador de financiación" subtitle="Calculá cuotas y costo financiero total y entregale al cliente un PDF con el cronograma." />
      <div className="grid-2" style={{ alignItems: 'start', gap: 20 }}>
        <div className="stack-lg">
          <Card title="Vehículo">
            <div className="stack">
              <Segmented block value={mode} onChange={v => { setMode(v); setAnticipoMonto(null); }} options={[
                { value: 'catalogo', label: 'Del catálogo', icon: <I.Car size={15} /> },
                { value: 'manual', label: 'Cargar a mano', icon: <I.Edit size={15} /> },
              ]} />
              {mode === 'catalogo' ? (
                stock.length ? (
                  <>
                    <div className="field">
                      <label className="field-label" htmlFor="sim-veh">Vehículo en stock</label>
                      <select id="sim-veh" className="select" value={vehicleId} onChange={e => { setVehicleId(e.target.value); setAnticipoMonto(null); }}>
                        <option value="">Elegí un vehículo…</option>
                        {stock.map(v => <option key={v.id} value={v.id}>{vehicleTitle(v)}{v.anio && !vehicleTitle(v).includes(String(v.anio)) ? ` ${v.anio}` : ''}{v.patente ? ` · ${v.patente}` : ''} — {v.precioVenta ? fmtMoney(v.precioVenta) : 'sin precio'}</option>)}
                      </select>
                    </div>
                    {vehicle && (
                      <div className="row card flat" style={{ padding: 10 }}>
                        {vehicle.thumb ? <img src={vehicle.thumb} alt="" style={{ width: 72, height: 50, objectFit: 'cover', borderRadius: 8 }} /> : <span className="empty-icon" style={{ width: 72, height: 50, margin: 0 }}><I.Car /></span>}
                        <div className="grow">
                          <div className="bold">{vehicleTitle(vehicle)}</div>
                          <div className="tiny muted">{[vehicle.anio, fmtKm(vehicle.kilometros), vehicle.combustible].filter(Boolean).join(' · ')}</div>
                        </div>
                        <div className="bold num">{vehicle.precioVenta ? fmtMoney(vehicle.precioVenta) : <Badge tone="amber">Sin precio</Badge>}</div>
                      </div>
                    )}
                    {vehicle && !vehicle.precioVenta && <Alert tone="warning">Este vehículo no tiene precio de venta. Cargalo en el catálogo o usá “Cargar a mano”.</Alert>}
                  </>
                ) : <Alert tone="info">No hay vehículos en stock. <Link to="/catalogo">Cargá uno en el catálogo</Link> o usá “Cargar a mano”.</Alert>
              ) : (
                <div className="grid-2">
                  <Input label="Vehículo" value={manual.descripcion} onChange={e => setManual(m => ({ ...m, descripcion: e.target.value }))} placeholder="Ej: Fiat Cronos 1.3 2022" maxLength={150} />
                  <Input label="Precio" type="number" min="0" suffix="$" value={manual.precio} onChange={e => { setManual(m => ({ ...m, precio: e.target.value })); setAnticipoMonto(null); }} />
                </div>
              )}
              <Input label="Cliente (opcional, para el PDF)" value={cliente} onChange={e => setCliente(e.target.value)} maxLength={120} />
            </div>
          </Card>

          <Card title="Condiciones" subtitle={fin.entidad ? `Valores predeterminados de ${fin.entidad}` : 'Precargadas con los valores del concesionario'}
            actions={changed && <Button size="sm" variant="ghost" onClick={() => { setF(fromDefaults(fin)); setAnticipoMonto(null); }} icon={<I.Refresh size={14} />}>Restaurar</Button>}>
            <div className="stack">
              <div className="grid-2">
                <Input label="Anticipo" type="number" min="0" suffix="$" error={anticipoError}
                  value={anticipoMonto !== null ? anticipoMonto : (precio ? anticipo : '')}
                  onChange={e => setAnticipoMonto(e.target.value)} hint={precio ? `${((anticipo / precio) * 100 || 0).toFixed(1)}% del precio` : null} />
                <Input label="Anticipo %" type="number" min="0" max="100" step="0.5" suffix="%" value={f.anticipoPct}
                  onChange={e => { set('anticipoPct', e.target.value); setAnticipoMonto(null); }} />
                <Input label="TNA" type="number" min="0" step="0.01" suffix="%" value={f.tna} onChange={e => set('tna', e.target.value)}
                  hint={fin.tna === null || fin.tna === undefined ? (isAdmin ? <Link to="/configuracion?tab=financiacion">Configurar TNA predeterminada</Link> : 'Pedile al administrador que configure la TNA') : null} />
                <div className="field">
                  <label className="field-label" htmlFor="sim-cuotas">Cuotas</label>
                  <select id="sim-cuotas" className="select" value={f.cuotas} onChange={e => set('cuotas', e.target.value)}>
                    {[...new Set([...CUOTAS, Number(f.cuotas)])].sort((a, b) => a - b).map(c => <option key={c} value={c}>{c} cuotas</option>)}
                  </select>
                </div>
                <Input label="Quebranto" type="number" min="0" step="0.01" suffix="%" value={f.quebrantoPct} onChange={e => set('quebrantoPct', e.target.value)} hint="Sobre el monto financiado" />
                <Input label="Prenda" type="number" min="0" step="0.01" suffix="%" value={f.prendaPct} onChange={e => set('prendaPct', e.target.value)} disabled={!f.prendaIncluida} hint="Sobre el precio del vehículo" />
                <Input label="Gastos de otorgamiento" type="number" min="0" suffix="$" value={f.gastosOtorgamiento} onChange={e => set('gastosOtorgamiento', e.target.value)} />
                <Input label="Gasto mensual" type="number" min="0" suffix="$" value={f.gastoMensual} onChange={e => set('gastoMensual', e.target.value)} hint="Seguro / administración" />
              </div>
              <Switch checked={f.prendaIncluida} onChange={v => set('prendaIncluida', v)} label="Crédito prendario" description="Suma el costo de inscripción de la prenda al capital" />
              <Switch checked={f.ivaIntereses} onChange={v => set('ivaIntereses', v)} label="IVA 21% sobre intereses" />
            </div>
          </Card>
        </div>

        <div className="sticky-desktop" style={{ position: 'sticky', top: 'calc(var(--topbar-h) + 16px)' }}>
          <Card title="Resultado">
            {!r || anticipoError ? (
              <div className="empty"><div className="empty-icon"><I.Calculator /></div>
                {!precio ? 'Elegí un vehículo con precio para simular.' : f.tna === '' ? 'Ingresá la TNA.' : anticipoError || 'Revisá los datos.'}
              </div>
            ) : (
              <div className="stack">
                <div className="hero-number">
                  <div className="tiny bold faint" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>{variable ? 'Primera cuota' : 'Cuota mensual'}</div>
                  <div className="value">{fmtMoney(r.cuotaInicial)}</div>
                  <div className="small muted mt-1">{r.plan.length} cuotas · TNA {fmtPct(parseNum(f.tna))}{variable ? ` · última ${fmtMoney(r.cuotaFinal)}` : ''}</div>
                </div>
                <div>
                  <div className="line-item"><span className="muted">Precio</span><b className="num">{fmtMoney(precio)}</b></div>
                  <div className="line-item"><span className="muted">Anticipo</span><b className="num">− {fmtMoney(anticipo)}</b></div>
                  <div className="line-item"><span className="muted">Monto a financiar</span><b className="num">{fmtMoney(r.neto)}</b></div>
                  {r.quebranto > 0 && <div className="line-item"><span className="muted">+ Quebranto</span><span className="num">{fmtMoney(r.quebranto)}</span></div>}
                  {r.prenda > 0 && <div className="line-item"><span className="muted">+ Prenda</span><span className="num">{fmtMoney(r.prenda)}</span></div>}
                  {r.gastosOtorgamiento > 0 && <div className="line-item"><span className="muted">+ Gastos de otorgamiento</span><span className="num">{fmtMoney(r.gastosOtorgamiento)}</span></div>}
                  <div className="line-item"><span className="muted">Capital del crédito</span><b className="num">{fmtMoney(r.capital)}</b></div>
                </div>
                <div className="grid-2" style={{ gap: 8 }}>
                  <div className="money"><div className="label">CFTNA (con IVA)</div><div className="value text-warning">{fmtPct(r.cftna)}</div></div>
                  <div className="money"><div className="label">CFTEA (con IVA)</div><div className="value">{fmtPct(r.cftea)}</div></div>
                  <div className="money"><div className="label">TEA</div><div className="value">{fmtPct(r.tea)}</div></div>
                  <div className="money"><div className="label">Total de intereses</div><div className="value">{fmtMoney(r.totInteres + r.totIva)}</div></div>
                </div>
                {fin.cft_informado ? <p className="tiny faint">CFTNA informado por la entidad: {fmtPct(Number(fin.cft_informado))}</p> : null}
                <div className="line-item total"><span>Total a pagar</span><span className="num">{fmtMoney(r.totalAPagar)}</span></div>
                <div className="row">
                  <Button variant="primary" className="grow" onClick={pdf} icon={<I.Download size={16} />}>PDF para el cliente</Button>
                  <Button onClick={() => setShowPlan(s => !s)}>{showPlan ? 'Ocultar' : 'Ver'} cronograma</Button>
                </div>
                {showPlan && (
                  <div className="table-wrap card flat" style={{ maxHeight: 320, overflowY: 'auto' }}>
                    <table className="table">
                      <thead><tr><th>N°</th><th className="num">Capital</th><th className="num">Interés</th>{r.totIva > 0 && <th className="num">IVA</th>}<th className="num">Cuota</th><th className="num">Saldo</th></tr></thead>
                      <tbody>{r.plan.map(p => (
                        <tr key={p.k}><td>{p.k}</td><td className="num">{fmtMoney(p.amortizacion)}</td><td className="num">{fmtMoney(p.interes)}</td>{r.totIva > 0 && <td className="num">{fmtMoney(p.iva)}</td>}<td className="num bold">{fmtMoney(p.cuota)}</td><td className="num muted">{fmtMoney(p.saldo)}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                <p className="tiny faint">Sistema francés. El CFT se calcula como TIR del flujo del cliente e incluye intereses, quebranto, prenda, gastos e IVA.</p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
