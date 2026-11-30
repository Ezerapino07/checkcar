import { useMemo, useState } from 'react';
import { useData } from '../context/data';
import { exportCsv } from '../lib/export';
import { fmtMoney, fmtMonth, daysBetween } from '../lib/format';
import { vehicleTitle, profit } from '../lib/vehicle';
import { Button, Card, Empty, PageHeader, Stat } from '../components/ui';
import { I } from '../components/icons';

function Ranking({ title, rows, format = v => v }) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return (
    <Card title={title}>
      {rows.length ? (
        <div className="stack">
          {rows.slice(0, 8).map(([name, val]) => (
            <div key={name}>
              <div className="row-between small mb-2"><span className="bold truncate">{name}</span><span className="muted num">{format(val)}</span></div>
              <div className="bar"><span style={{ width: `${(val / max) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      ) : <p className="small faint">Sin datos</p>}
    </Card>
  );
}

export default function Sales() {
  const { sold } = useData();
  const [anio, setAnio] = useState('');
  const anios = useMemo(() => [...new Set(sold.map(v => v.fechaVenta?.slice(0, 4)).filter(Boolean))].sort().reverse(), [sold]);
  const list = useMemo(() => sold.filter(v => !anio || v.fechaVenta?.startsWith(anio)), [sold, anio]);

  const r = useMemo(() => {
    const byMarca = {}, byModelo = {}, byMes = {};
    let ganancia = 0, facturado = 0, dias = 0, conDias = 0;
    for (const v of list) {
      const p = profit(v);
      ganancia += p.ganancia;
      facturado += Number(v.precioVenta) || 0;
      if (v.marca) byMarca[v.marca] = (byMarca[v.marca] || 0) + 1;
      const mod = [v.marca, v.modelo].filter(Boolean).join(' ');
      if (mod) byModelo[mod] = (byModelo[mod] || 0) + 1;
      const d = daysBetween(v.fechaIngreso, v.fechaVenta);
      if (d !== null) { dias += d; conDias++; }
      const m = v.fechaVenta?.slice(0, 7);
      if (m) {
        byMes[m] ||= { count: 0, facturado: 0, ganancia: 0 };
        byMes[m].count++; byMes[m].facturado += Number(v.precioVenta) || 0; byMes[m].ganancia += p.ganancia;
      }
    }
    const sortDesc = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
    return {
      ganancia, facturado, promDias: conDias ? Math.round(dias / conDias) : null,
      marcas: sortDesc(byMarca), modelos: sortDesc(byModelo),
      meses: Object.entries(byMes).sort((a, b) => b[0].localeCompare(a[0])),
    };
  }, [list]);

  const exportExcel = () => exportCsv(r.meses.map(([m, x]) => ({ m, ...x })), [
    { label: 'Mes', get: x => fmtMonth(x.m) }, { label: 'Unidades', key: 'count' },
    { label: 'Facturación', get: x => Math.round(x.facturado) }, { label: 'Ganancia', get: x => Math.round(x.ganancia) },
  ], 'ventas-por-mes');

  return (
    <>
      <PageHeader title="Reportes de ventas" subtitle="Rendimiento comercial por período, marca y modelo"
        actions={<>
          <select className="select" style={{ width: 'auto' }} value={anio} onChange={e => setAnio(e.target.value)} aria-label="Año">
            <option value="">Todos los años</option>{anios.map(a => <option key={a}>{a}</option>)}
          </select>
          <Button onClick={exportExcel} icon={<I.Download size={16} />} disabled={!list.length}>Excel</Button>
        </>} />

      {!list.length ? <Card><Empty icon={<I.Chart />} title="Sin ventas para analizar">Los reportes se arman a partir de los vehículos vendidos.</Empty></Card> : (
        <>
          <div className="stats mb-6">
            <Stat label="Unidades vendidas" value={list.length} icon={<I.Car />} tone="blue" />
            <Stat label="Facturación" value={fmtMoney(r.facturado)} icon={<I.Dollar />} tone="purple" />
            <Stat label="Ganancia total" value={fmtMoney(r.ganancia)} sub={`Promedio ${fmtMoney(r.ganancia / list.length)} por unidad`} icon={<I.Chart />} tone={r.ganancia >= 0 ? 'green' : 'red'} />
            <Stat label="Días promedio de venta" value={r.promDias !== null ? `${r.promDias} días` : '—'} icon={<I.Clock />} tone="amber" />
          </div>
          <div className="grid-2 mb-6">
            <Ranking title="Marcas más vendidas" rows={r.marcas} format={v => `${v} u.`} />
            <Ranking title="Modelos más vendidos" rows={r.modelos} format={v => `${v} u.`} />
          </div>
          <Card title="Resultados por mes" bodyClassName={null}>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Mes</th><th className="num">Unidades</th><th className="num">Facturación</th><th className="num">Ganancia</th><th className="num hide-sm">Ganancia por unidad</th></tr></thead>
                <tbody>
                  {r.meses.map(([m, x]) => (
                    <tr key={m}>
                      <td className="bold">{fmtMonth(m)}</td>
                      <td className="num">{x.count}</td>
                      <td className="num">{fmtMoney(x.facturado)}</td>
                      <td className={`num bold ${x.ganancia >= 0 ? 'text-success' : 'text-danger'}`}>{fmtMoney(x.ganancia)}</td>
                      <td className="num hide-sm">{fmtMoney(x.ganancia / x.count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <p className="tiny faint mt-3">Ganancia = precio de venta − precio de compra − gastos cargados.{list.some(v => !v.precioCompra) && ` Hay ${list.filter(v => !v.precioCompra).length} venta(s) sin precio de compra: su ganancia aparece inflada.`}</p>
        </>
      )}
    </>
  );
}
