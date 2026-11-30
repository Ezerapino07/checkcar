import { useMemo, useState } from 'react';
import { useData } from '../context/data';
import { useAuth } from '../context/auth';
import { exportCsv } from '../lib/export';
import { printDocument, td, th, table } from '../lib/print';
import { fmtDate, fmtMoney, fmtMonth, daysBetween } from '../lib/format';
import { vehicleTitle, profit } from '../lib/vehicle';
import { Button, Card, Empty, PageHeader, SearchInput, Stat } from '../components/ui';
import VehicleDetail from '../components/VehicleDetail';
import { I } from '../components/icons';

export default function Sold() {
  const { sold, clients } = useData();
  const { tenant } = useAuth();
  const [mes, setMes] = useState('');
  const [vendedor, setVendedor] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);

  const meses = useMemo(() => [...new Set(sold.map(v => v.fechaVenta?.slice(0, 7)).filter(Boolean))].sort().reverse(), [sold]);
  const vendedores = useMemo(() => [...new Set(sold.map(v => v.vendedor).filter(Boolean))].sort(), [sold]);
  const cliente = v => clients.find(c => String(c.id) === v.clienteVentaId);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sold
      .filter(v => (!mes || v.fechaVenta?.startsWith(mes)) && (!vendedor || v.vendedor === vendedor)
        && (!s || [v.titulo, v.marca, v.modelo, v.patente, v.vendedor].some(x => (x || '').toLowerCase().includes(s))))
      .sort((a, b) => (b.fechaVenta || '').localeCompare(a.fechaVenta || ''));
  }, [sold, mes, vendedor, q]);

  const total = list.reduce((a, v) => a + profit(v).ganancia, 0);
  const facturado = list.reduce((a, v) => a + (Number(v.precioVenta) || 0), 0);

  const ranking = useMemo(() => {
    const r = {};
    for (const v of sold.filter(x => !mes || x.fechaVenta?.startsWith(mes))) {
      if (!v.vendedor) continue;
      r[v.vendedor] ||= { count: 0, ganancia: 0 };
      r[v.vendedor].count++;
      r[v.vendedor].ganancia += profit(v).ganancia;
    }
    return Object.entries(r).sort((a, b) => b[1].count - a[1].count || b[1].ganancia - a[1].ganancia);
  }, [sold, mes]);

  const periodo = [mes ? fmtMonth(mes) : 'Todos los meses', vendedor && `Vendedor: ${vendedor}`].filter(Boolean).join(' · ');

  const exportExcel = () => exportCsv(list, [
    { label: 'Vehículo', get: vehicleTitle }, { label: 'Patente', key: 'patente' }, { label: 'Fecha de venta', key: 'fechaVenta' },
    { label: 'Días en stock', get: v => daysBetween(v.fechaIngreso, v.fechaVenta) ?? '' }, { label: 'Vendedor', key: 'vendedor' },
    { label: 'Cliente', get: v => cliente(v)?.nombre || '' }, { label: 'Compra', key: 'precioCompra' }, { label: 'Gastos', get: v => profit(v).gastos },
    { label: 'Venta', key: 'precioVenta' }, { label: 'Ganancia', get: v => profit(v).ganancia }, { label: 'Margen %', get: v => profit(v).pct.toFixed(1) },
  ], 'vendidos');

  const exportPdf = () => printDocument({
    tenant, title: 'Vehículos vendidos', subtitle: `${periodo} · ${list.length} unidad(es) · Ganancia ${fmtMoney(total)}`, landscape: true, accent: '#16a34a',
    body: table(
      ['Vehículo', 'Fecha', 'Vendedor', 'Cliente'].map(h => th(h)).concat(['Compra', 'Venta', 'Ganancia'].map(h => th(h, 'r'))),
      list.map(v => {
        const p = profit(v);
        return `<tr>${td(vehicleTitle(v))}${td(fmtDate(v.fechaVenta))}${td(v.vendedor || '—')}${td(cliente(v)?.nombre || '—')}${td(fmtMoney(v.precioCompra), 'r')}${td(fmtMoney(v.precioVenta), 'r')}${td(fmtMoney(p.ganancia), `r ${p.ganancia >= 0 ? 'pos' : 'neg'}`)}</tr>`;
      })
    ),
  });

  return (
    <>
      <PageHeader title="Vendidos" subtitle="Historial de ventas, compradores y desempeño del equipo"
        actions={<>
          <Button onClick={exportExcel} icon={<I.Download size={16} />} disabled={!list.length}>Excel</Button>
          <Button onClick={exportPdf} icon={<I.File size={16} />} disabled={!list.length}>PDF</Button>
        </>} />

      <Card className="mb-4">
        <div className="row wrap">
          <SearchInput className="grow" value={q} onChange={setQ} placeholder="Buscar vehículo, patente o vendedor…" />
          <select className="select" style={{ width: 'auto' }} value={mes} onChange={e => setMes(e.target.value)} aria-label="Mes">
            <option value="">Todos los meses</option>{meses.map(m => <option key={m} value={m}>{fmtMonth(m)}</option>)}
          </select>
          <select className="select" style={{ width: 'auto' }} value={vendedor} onChange={e => setVendedor(e.target.value)} aria-label="Vendedor">
            <option value="">Todos los vendedores</option>{vendedores.map(v => <option key={v}>{v}</option>)}
          </select>
        </div>
      </Card>

      <div className="stats mb-4">
        <Stat label="Unidades vendidas" value={list.length} icon={<I.CheckCircle />} tone="green" />
        <Stat label="Facturación" value={fmtMoney(facturado)} icon={<I.Dollar />} tone="blue" />
        <Stat label="Ganancia" value={fmtMoney(total)} sub={list.length ? `Promedio ${fmtMoney(total / list.length)}` : null} icon={<I.Chart />} tone={total >= 0 ? 'green' : 'red'} />
      </div>

      {ranking.length > 0 && (
        <Card title="Ranking de vendedores" subtitle={mes ? fmtMonth(mes) : 'Histórico'} className="mb-4">
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
            {ranking.map(([name, s], i) => (
              <button key={name} className="card flat row" style={{ padding: 12, cursor: 'pointer', textAlign: 'left', borderColor: vendedor === name ? 'var(--primary)' : undefined, background: vendedor === name ? 'var(--primary-soft)' : undefined, color: 'inherit' }}
                onClick={() => setVendedor(vendedor === name ? '' : name)}>
                <span className={`avatar tone-${['green', 'blue', 'amber'][i] || 'gray'}`}>{i + 1}</span>
                <span className="grow">
                  <span className="bold truncate" style={{ display: 'block' }}>{name}</span>
                  <span className="tiny muted">{s.count} venta{s.count === 1 ? '' : 's'} · {fmtMoney(s.ganancia)}</span>
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      <Card bodyClassName={null}>
        {list.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Vehículo</th><th>Fecha</th><th className="hide-sm">Vendedor</th><th className="hide-sm">Comprador</th><th className="num">Venta</th><th className="num">Ganancia</th></tr></thead>
              <tbody>
                {list.map(v => {
                  const p = profit(v);
                  const c = cliente(v);
                  return (
                    <tr key={v.id} className="clickable" onClick={() => setOpen(v.id)}>
                      <td>
                        <div className="row">
                          {v.thumb ? <img src={v.thumb} alt="" style={{ width: 48, height: 34, objectFit: 'cover', borderRadius: 6 }} /> : <span className="empty-icon" style={{ width: 48, height: 34, margin: 0 }}><I.Car size={16} /></span>}
                          <div><div className="bold">{vehicleTitle(v)}</div><div className="tiny faint">{[v.patente, daysBetween(v.fechaIngreso, v.fechaVenta) !== null && `${daysBetween(v.fechaIngreso, v.fechaVenta)} días en stock`].filter(Boolean).join(' · ')}</div></div>
                        </div>
                      </td>
                      <td className="nowrap">{fmtDate(v.fechaVenta)}</td>
                      <td className="hide-sm muted">{v.vendedor || '—'}</td>
                      <td className="hide-sm">{c ? <><div>{c.nombre}</div>{c.telefono && <div className="tiny faint">{c.telefono}</div>}</> : <span className="faint">—</span>}</td>
                      <td className="num">{fmtMoney(v.precioVenta)}</td>
                      <td className={`num bold ${p.ganancia >= 0 ? 'text-success' : 'text-danger'}`}>{fmtMoney(p.ganancia)}<div className="tiny faint" style={{ fontWeight: 400 }}>{p.pct.toFixed(1)}%</div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={<I.CheckCircle />} title="Sin ventas">{sold.length ? 'No hay ventas con estos filtros.' : 'Cuando marques un vehículo como "Vendido" aparece acá.'}</Empty>}
      </Card>
      {open && <VehicleDetail vehicleId={open} onClose={() => setOpen(null)} />}
    </>
  );
}
