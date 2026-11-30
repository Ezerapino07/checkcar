import { useState } from 'react';
import { fmtMoney, parseNum } from '../../lib/format';
import { Alert, Card, Input, PageHeader, Select } from '../../components/ui';
import { I } from '../../components/icons';

// Fuentes: DNRPA y relevamientos de prensa — tasas de referencia 2026
const PROVINCIAS = [
  ['Buenos Aires (Prov.)', 3.0], ['CABA', 3.0], ['Santa Cruz', 3.0], ['Chubut', 2.0], ['Río Negro', 2.0], ['Jujuy', 2.0],
  ['Salta', 2.0], ['Misiones', 2.0], ['Chaco', 1.8], ['Córdoba', 1.5], ['Mendoza', 1.5], ['Neuquén', 1.5], ['La Pampa', 1.5],
  ['Entre Ríos', 1.2], ['Santa Fe', 1.2], ['Tucumán', 1.0], ['Catamarca', 1.0], ['Corrientes', 1.0], ['Santiago del Estero', 1.0],
  ['Tierra del Fuego', 1.0], ['La Rioja', 0.7], ['Formosa', 0.7], ['San Juan', 0.5], ['San Luis', 0.5],
].map(([name, sellos]) => ({ name, sellos }));
const GASTOS_FIJOS = [['Formulario 08', 6120], ['Formulario 13', 4068], ['Alta impositiva', 3490], ['Libre deuda', 3390]];
const TOTAL_FIJOS = GASTOS_FIJOS.reduce((a, [, m]) => a + m, 0);
const HONORARIOS = 1.6;

const Line = ({ label, sub, value, strong }) => (
  <div className="line-item">
    <div><div className={strong ? 'bold' : ''}>{label}</div>{sub && <div className="tiny faint">{sub}</div>}</div>
    <span className={`num ${strong ? 'bold' : ''}`}>{fmtMoney(value)}</span>
  </div>
);

export default function Transfer() {
  const [valor, setValor] = useState('');
  const [prov, setProv] = useState('');
  const base = parseNum(valor);
  const p = PROVINCIAS.find(x => x.name === prov);
  const arancel = Math.round(base * 0.01);
  const sellos = p ? Math.round(base * p.sellos / 100) : 0;
  const honorarios = Math.round(base * HONORARIOS / 100);
  const total = arancel + TOTAL_FIJOS + sellos + honorarios;

  return (
    <>
      <PageHeader title="Costo de transferencia" subtitle="Estimá el costo total de transferir un vehículo usado en Argentina." />
      <div className="grid-2" style={{ alignItems: 'start', gap: 20 }}>
        <Card title="Datos">
          <div className="stack">
            <Input label="Valor del vehículo" type="number" min="0" suffix="$" value={valor} onChange={e => setValor(e.target.value)} hint="Usá el mayor entre la valuación DNRPA y el precio de la operación." />
            <Select label="Provincia de radicación" value={prov} onChange={e => setProv(e.target.value)} placeholder="Seleccionar…" options={PROVINCIAS.map(x => ({ value: x.name, label: `${x.name} (sellos ${x.sellos}%)` }))} />
          </div>
        </Card>
        <Card title={p ? `Detalle — ${p.name}` : 'Detalle'}>
          {!base || !p ? <div className="empty"><div className="empty-icon"><I.Transfer /></div>Completá el valor y la provincia.</div> : (
            <div className="stack">
              <div>
                <Line label="Arancel DNRPA (1%)" value={arancel} />
                {GASTOS_FIJOS.map(([l, m]) => <Line key={l} label={l} value={m} />)}
                <Line label={`Impuesto de sellos (${p.sellos}%)`} value={sellos} />
                <Line label={`Honorarios del registro (${HONORARIOS}%)`} value={honorarios} />
              </div>
              <div className="line-item total"><span>Total estimado</span><span className="num">{fmtMoney(total)}</span></div>
              <Alert tone="warning">Estimación con aranceles DNRPA 2026. No incluye gestoría ni verificación policial. Los montos varían según el registro y cambios normativos.</Alert>
            </div>
          )}
        </Card>
      </div>
      {base > 0 && (
        <Card title="Comparativa por provincia" className="mt-6" bodyClassName={null}>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Provincia</th><th className="num">Sellos</th><th className="num">Total estimado</th></tr></thead>
              <tbody>{PROVINCIAS.map(x => (
                <tr key={x.name} className={`clickable${x.name === prov ? ' selected' : ''}`} onClick={() => setProv(x.name)}>
                  <td className={x.name === prov ? 'bold' : ''}>{x.name}</td><td className="num">{x.sellos}%</td>
                  <td className="num">{fmtMoney(arancel + TOTAL_FIJOS + Math.round(base * x.sellos / 100) + honorarios)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
