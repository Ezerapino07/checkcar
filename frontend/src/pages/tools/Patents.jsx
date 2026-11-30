import { useState } from 'react';
import { fmtMoney, parseNum } from '../../lib/format';
import { Alert, Badge, Button, Card, Input, PageHeader, Segmented, Select } from '../../components/ui';
import { I } from '../../components/icons';

// Alícuotas de impuesto automotor por provincia (referencia 2025/2026)
const PROV = {
  buenos_aires: { nombre: 'Buenos Aires (PBA)', escalas: [{ desde: 0, hasta: 14100000, fijo: 0, ali: 0.01 }, { desde: 14100000, hasta: 18700000, fijo: 141000, ali: 0.02 }, { desde: 18700000, hasta: 25000000, fijo: 233000, ali: 0.025 }, { desde: 25000000, hasta: 35000000, fijo: 390500, ali: 0.035 }, { desde: 35000000, fijo: 740500, ali: 0.045 }], marginal: true, pickupAli: 0.015, pickupDif: true, pickupNota: 'Pick-up: 1,5% solo si está afectada a actividad laboral (autónomo/monotributo). Sin afectación, paga escala general.', frec: 'mensual', cuotas: 10, elecExento: true, hibridoExento: true, nota: 'Desde 2026: 10 cuotas mensuales (mar–dic). Eléctrico/Híbrido: exentos (solicitar en ARBA). Desc. 15% pago anual.' },
  caba: { nombre: 'CABA', escalas: [{ hasta: 5000000, ali: 0.016 }, { hasta: 12000000, ali: 0.02 }, { hasta: 25000000, ali: 0.025 }, { hasta: 50000000, ali: 0.035 }, { hasta: 100000000, ali: 0.05 }, { ali: 0.06 }], pickupAli: 0.023, pickupDif: true, frec: 'bimestral', cuotas: 6, elecExento: true, hibridoEsc: true, nota: 'Eléctrico: exento permanente. Híbrido: años 1-2 exento, año 3 paga 40%, año 4 paga 60%, año 5 paga 80%, año 6+ completo. Pick-up/utilitario: 2,3% fijo. Desc. 10% pago anual. (Escala auto aproximada)' },
  cordoba: { nombre: 'Córdoba', escalas: [{ ali: 0.015 }], luxoAli: 0.021, luxoUmbral: 48000000, frec: 'mensual', cuotas: 12, elecDesc: 0.5, hibridoDesc: 0.5, anioExento: 2008, nota: '1,5% general. Lujo (>$48M fiscal): 2,1%. Modelos ≤2008: exentos. Eléctrico/Híbrido (fab. en Córdoba): 50% desc. Desc. 30% buenos contribuyentes.' },
  santa_fe: { nombre: 'Santa Fe', escalas: [{ ali: 0.023 }], frec: 'bimestral', cuotas: 6, elecExento: true, hibridoExento: true, nota: '2,3%. Eléctrico/Híbrido: exentos hasta 2030 (cond. integración nacional). Desc. 35% anual; 15% débito automático.' },
  mendoza: { nombre: 'Mendoza', escalas: [{ hasta: 5700000, ali: 0.015 }, { hasta: 11400000, ali: 0.016 }, { hasta: 19000000, ali: 0.017 }, { hasta: 28500000, ali: 0.018 }, { hasta: 38000000, ali: 0.020 }, { hasta: 47500000, ali: 0.0225 }, { hasta: 70300000, ali: 0.025 }, { ali: 0.030 }], frec: 'bimestral', cuotas: 6, elecDesc: 0.5, hibridoDesc: 0.5, anioExento: 1999, nota: 'Escala progresiva (Ley 9597/2024). Vehículos ≤1999: exentos. Eléctrico/Híbrido: 50% desc.' },
  tucuman: { nombre: 'Tucumán', escalas: [{ ali: 0.02 }], frec: 'bimestral', cuotas: 6, nota: '2% única.' },
  salta: { nombre: 'Salta', escalas: [{ ali: 0.02 }], frec: 'bimestral', cuotas: 6, nota: '2% única.' },
  entre_rios: { nombre: 'Entre Ríos', escalas: [{ ali: 0.0267 }], frec: 'bimestral', cuotas: 6, elecExentoAnios: 5, hibridoExentoAnios: 5, nota: '2,67%. Eléctrico/Híbrido (incl. PHEV, FCEV): exentos primeros 5 años (Ley 10.949).' },
  corrientes: { nombre: 'Corrientes', escalas: [{ ali: 0.025 }], frec: 'bimestral', cuotas: 6, nota: '2,5% única.' },
  misiones: { nombre: 'Misiones', escalas: [{ ali: 0.02 }], frec: 'bimestral', cuotas: 6, nota: '2% única.' },
  chaco: { nombre: 'Chaco', escalas: [{ ali: 0.006 }], frec: 'bimestral', cuotas: 6, nota: '0,6% — la más baja del país.' },
  formosa: { nombre: 'Formosa', escalas: [{ ali: 0.02 }], frec: 'bimestral', cuotas: 6, nota: '2% única.' },
  santiago: { nombre: 'Santiago del Estero', escalas: [{ ali: 0.018 }], frec: 'bimestral', cuotas: 6, nota: '1,8% única.' },
  la_rioja: { nombre: 'La Rioja', escalas: [{ ali: 0.025 }], frec: 'bimestral', cuotas: 6, nota: '2,5% única.' },
  catamarca: { nombre: 'Catamarca', escalas: [{ ali: 0.02 }], frec: 'bimestral', cuotas: 6, nota: '2% única.' },
  jujuy: { nombre: 'Jujuy', escalas: [{ ali: 0.02 }], frec: 'bimestral', cuotas: 6, nota: '2% única.' },
  san_juan: { nombre: 'San Juan', escalas: [{ ali: 0.02 }], frec: 'bimestral', cuotas: 6, elecExento: true, hibridoExento: true, nota: '2% única. Eléctrico/Híbrido: exentos.' },
  san_luis: { nombre: 'San Luis', escalas: [{ ali: 0.035 }], frec: 'bimestral', cuotas: 6, elecExento: true, nota: '3,5% única. Eléctrico: exento.' },
  la_pampa: { nombre: 'La Pampa', escalas: [{ hasta: 624793, ali: 0.02 }, { hasta: 1338568, ali: 0.023 }, { hasta: 2230943, ali: 0.025 }, { hasta: 3122774, ali: 0.026 }, { hasta: 4015156, ali: 0.027 }, { hasta: 4907528, ali: 0.028 }, { hasta: 5799926, ali: 0.029 }, { ali: 0.030 }], frec: 'bimestral', cuotas: 6, nota: 'Escala progresiva por tramos (Ley Impositiva 2025).' },
  rio_negro: { nombre: 'Río Negro', escalas: [{ ali: 0.035 }], frec: 'bimestral', cuotas: 6, nota: '3,5%. Posibles beneficios eléctrico/híbrido (verificar con organismo provincial).' },
  neuquen: { nombre: 'Neuquén', escalas: [{ ali: 0.025 }], frec: 'bimestral', cuotas: 6, nota: '2,5%. Beneficio parcial eléctrico/híbrido (varía por municipio).' },
  chubut: { nombre: 'Chubut', escalas: [{ ali: 0.027 }], frec: 'bimestral', cuotas: 6, nota: '2,7%. Posibles beneficios eléctrico/híbrido (verificar).' },
  santa_cruz: { nombre: 'Santa Cruz', escalas: [{ ali: 0.025 }], frec: 'bimestral', cuotas: 6, nota: '2,5% única.' },
  tierra_del_fuego: { nombre: 'Tierra del Fuego', escalas: [{ ali: 0.035 }], frec: 'bimestral', cuotas: 6, elecExento: true, municipal: true, nota: 'Impuesto MUNICIPAL (Ushuaia / Río Grande). Alícuota estimada ~3-4%. Eléctrico: exento (Ord. 3.812). Verificar con el municipio.' },
};

function calcPatente(provId, valor, tipo, motor, anio) {
  const p = PROV[provId];
  if (!p) return null;
  const v = Number(valor), an = Number(anio), edad = new Date().getFullYear() - an;
  if (p.anioExento && an <= p.anioExento) return { exento: true, razon: `Los modelos ${p.anioExento} y anteriores están exentos en ${p.nombre}.`, p };
  if (motor === 'electrico') {
    if (p.elecExento) return { exento: true, razon: `Los vehículos 100% eléctricos están exentos en ${p.nombre}.`, p };
    if (p.elecExentoAnios && edad < p.elecExentoAnios) return { exento: true, razon: `Eléctrico con menos de ${p.elecExentoAnios} años: exento en ${p.nombre}.`, p };
  }
  if (motor === 'hibrido') {
    if (p.hibridoExento) return { exento: true, razon: `Los vehículos híbridos están exentos en ${p.nombre}.`, p };
    if (p.hibridoExentoAnios && edad < p.hibridoExentoAnios) return { exento: true, razon: `Híbrido con menos de ${p.hibridoExentoAnios} años: exento en ${p.nombre}.`, p };
    if (p.hibridoEsc && provId === 'caba' && edad <= 2) return { exento: true, razon: 'Híbrido: exento los primeros 2 años en CABA.', p };
  }
  let base;
  if (tipo === 'pickup' && p.pickupDif) base = v * p.pickupAli;
  else if (p.luxoUmbral && v > p.luxoUmbral) base = v * p.luxoAli;
  else if (p.marginal) {
    const t = p.escalas.find(s => !s.hasta || v <= s.hasta) || p.escalas[p.escalas.length - 1];
    base = t.fijo + (v - (t.desde || 0)) * t.ali;
  } else {
    const t = p.escalas.find(s => !s.hasta || v <= s.hasta) || p.escalas[p.escalas.length - 1];
    base = v * t.ali;
  }
  let desc = 0, nota = '';
  if (motor === 'electrico' && p.elecDesc) { desc = p.elecDesc; nota = `Descuento del ${p.elecDesc * 100}% por vehículo eléctrico`; }
  if (motor === 'hibrido') {
    if (p.hibridoDesc) { desc = p.hibridoDesc; nota = `Descuento del ${p.hibridoDesc * 100}% por vehículo híbrido`; }
    if (p.hibridoEsc && provId === 'caba') {
      const t = { 3: [0.6, 40], 4: [0.4, 60], 5: [0.2, 80] }[edad];
      if (t) { desc = t[0]; nota = `Híbrido año ${edad} en CABA: paga el ${t[1]}% del impuesto`; }
    }
  }
  const anual = base * (1 - desc);
  return { exento: false, anual, cuota: anual / p.cuotas, aliEf: v > 0 ? (anual / v) * 100 : 0, nota, p, pickupDif: tipo === 'pickup' && p.pickupDif };
}

export default function Patents() {
  const [prov, setProv] = useState('');
  const [tipo, setTipo] = useState('auto');
  const [motor, setMotor] = useState('combustion');
  const [valor, setValor] = useState('');
  const [anio, setAnio] = useState(String(new Date().getFullYear()));
  const res = prov && parseNum(valor) > 0 ? calcPatente(prov, parseNum(valor), tipo, motor, anio) : null;
  const p = PROV[prov];

  return (
    <>
      <PageHeader title="Calculadora de patentes" subtitle="Estimá el impuesto automotor según provincia, valor fiscal y motorización." />
      <div className="grid-2 mb-6" style={{ alignItems: 'start', gap: 20 }}>
        <Card title="Datos del vehículo">
          <div className="stack">
            <Select label="Provincia" value={prov} onChange={e => setProv(e.target.value)} placeholder="Seleccionar…" options={Object.entries(PROV).map(([k, x]) => ({ value: k, label: x.nombre }))} />
            <div className="field"><span className="field-label">Tipo de vehículo</span>
              <Segmented block value={tipo} onChange={setTipo} options={[{ value: 'auto', label: 'Auto / SUV' }, { value: 'pickup', label: 'Pick-up' }]} /></div>
            {tipo === 'pickup' && p?.pickupDif && <Alert tone="warning">{p.pickupNota || 'Esta provincia tiene alícuota diferencial para pick-ups.'}</Alert>}
            <div className="field"><span className="field-label">Motorización</span>
              <Segmented block value={motor} onChange={setMotor} options={[{ value: 'combustion', label: 'Combustión' }, { value: 'hibrido', label: 'Híbrido' }, { value: 'electrico', label: 'Eléctrico' }]} /></div>
            <div className="grid-2">
              <Input label="Valor fiscal DNRPA" type="number" min="0" suffix="$" value={valor} onChange={e => setValor(e.target.value)} />
              <Input label="Año del modelo" type="number" min="1950" max={new Date().getFullYear() + 1} value={anio} onChange={e => setAnio(e.target.value)} />
            </div>
            {p && <Alert tone="info"><b>{p.nombre}:</b> {p.nota}</Alert>}
          </div>
        </Card>
        <Card title="Resultado">
          {!res ? <div className="empty"><div className="empty-icon"><I.Calculator /></div>Elegí provincia e ingresá el valor fiscal.</div>
            : res.exento ? (
              <div className="stack center">
                <div className="empty-icon tone-green"><I.CheckCircle /></div>
                <div className="bold text-success" style={{ fontSize: 18 }}>Exento de patente</div>
                <p className="muted">{res.razon}</p>
              </div>
            ) : (
              <div className="stack">
                {res.nota && <Alert tone="info">{res.nota}</Alert>}
                {res.pickupDif && <Alert tone="warning">Se aplicó la alícuota diferencial para pick-up.</Alert>}
                <div className="hero-number">
                  <div className="tiny bold faint" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>Cuota {res.p.frec}</div>
                  <div className="value">{fmtMoney(Math.round(res.cuota))}</div>
                  <div className="small muted">{res.p.cuotas} cuotas {res.p.frec === 'mensual' ? 'mensuales' : 'bimestrales'}</div>
                </div>
                <div className="grid-2">
                  <div className="money"><div className="label">Impuesto anual</div><div className="value">{fmtMoney(Math.round(res.anual))}</div></div>
                  <div className="money"><div className="label">Alícuota efectiva</div><div className="value">{res.aliEf.toFixed(2).replace('.', ',')}%</div></div>
                </div>
                <p className="tiny faint">Base: valor fiscal DNRPA. Cifras orientativas: verificá con el organismo recaudador de la provincia.</p>
              </div>
            )}
        </Card>
      </div>
      <Card title="Referencia por provincia" subtitle="Hacé click en una fila para usarla en la calculadora" bodyClassName={null}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Provincia</th><th>Alícuota</th><th>Pick-up</th><th>Eléctrico</th><th>Híbrido</th><th>Pago</th></tr></thead>
            <tbody>{Object.entries(PROV).map(([k, x]) => {
              const a = x.escalas.length === 1 ? `${(x.escalas[0].ali * 100).toFixed(1)}%` : `${(x.escalas[0].ali * 100).toFixed(1)}% – ${(x.escalas[x.escalas.length - 1].ali * 100).toFixed(1)}%`;
              const el = x.elecExento ? 'Exento' : x.elecExentoAnios ? `${x.elecExentoAnios} años exento` : x.elecDesc ? `−${x.elecDesc * 100}%` : '—';
              const hi = x.hibridoExento ? 'Exento' : x.hibridoExentoAnios ? `${x.hibridoExentoAnios} años exento` : x.hibridoDesc ? `−${x.hibridoDesc * 100}%` : x.hibridoEsc ? 'Escalonado' : '—';
              return (
                <tr key={k} className={`clickable${k === prov ? ' selected' : ''}`} onClick={() => { setProv(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                  <td className="bold">{x.nombre} {x.municipal && <Badge tone="amber">Municipal</Badge>}</td>
                  <td className="num" style={{ textAlign: 'left' }}>{a}</td>
                  <td>{x.pickupDif ? `${(x.pickupAli * 100).toFixed(1)}%` : <span className="faint">Igual</span>}</td>
                  <td>{el === '—' ? <span className="faint">—</span> : <Badge tone={el.startsWith('−') ? 'blue' : 'green'}>{el}</Badge>}</td>
                  <td>{hi === '—' ? <span className="faint">—</span> : <Badge tone={hi.startsWith('−') ? 'blue' : 'green'}>{hi}</Badge>}</td>
                  <td className="small muted">{x.cuotas} × {x.frec}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </Card>
      <Alert tone="warning" className="mt-4">Los montos en pesos cambian todos los años; las alícuotas son el dato más estable. El valor fiscal DNRPA difiere del valor de mercado.</Alert>
    </>
  );
}
