import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../context/data';
import { useAuth } from '../context/auth';
import { fmtMoney, fmtMonth, today, daysBetween } from '../lib/format';
import { vehicleTitle, profit, ALERT_DAYS } from '../lib/vehicle';
import { Badge, Card, Empty, PageHeader, Stat, Button } from '../components/ui';
import VehicleDetail from '../components/VehicleDetail';
import { I } from '../components/icons';

export default function Dashboard() {
  const { stock, sold, clients } = useData();
  const { user } = useAuth();
  const [open, setOpen] = useState(null);
  const thisMonth = today().slice(0, 7);

  const stats = useMemo(() => {
    const mes = sold.filter(v => v.fechaVenta?.slice(0, 7) === thisMonth);
    const ganMes = mes.reduce((a, v) => a + profit(v).ganancia, 0);
    const valorStock = stock.reduce((a, v) => a + (Number(v.precioVenta) || 0), 0);
    const invertido = stock.reduce((a, v) => a + profit(v).inversion, 0);
    const conDias = sold.filter(v => v.fechaIngreso && v.fechaVenta);
    const promDias = conDias.length ? Math.round(conDias.reduce((a, v) => a + daysBetween(v.fechaIngreso, v.fechaVenta), 0) / conDias.length) : null;
    // Últimos 6 meses
    const months = [];
    const d = new Date();
    for (let i = 5; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
      const vs = sold.filter(v => v.fechaVenta?.slice(0, 7) === key);
      months.push({ key, count: vs.length, ganancia: vs.reduce((a, v) => a + profit(v).ganancia, 0) });
    }
    return { mes, ganMes, valorStock, invertido, promDias, months };
  }, [stock, sold, thisMonth]);

  const alerts = stock.filter(v => v.fechaIngreso && daysBetween(v.fechaIngreso, today()) >= ALERT_DAYS)
    .sort((a, b) => a.fechaIngreso.localeCompare(b.fechaIngreso));
  const recientes = [...sold].sort((a, b) => (b.fechaVenta || '').localeCompare(a.fechaVenta || '')).slice(0, 6);
  const maxCount = Math.max(1, ...stats.months.map(m => m.count));
  const hour = new Date().getHours();
  const saludo = hour < 12 ? 'Buen día' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';

  return (
    <>
      <PageHeader title={`${saludo}, ${user?.nombre?.split(' ')[0] || ''}`} subtitle="Así está tu concesionario hoy." />

      <div className="stats mb-6">
        <Stat label="Vehículos en stock" value={stock.length} sub={`Valor de venta ${fmtMoney(stats.valorStock)}`} icon={<I.Car />} tone="blue" />
        <Stat label={`Vendidos en ${fmtMonth(thisMonth).split(' ')[0].toLowerCase()}`} value={stats.mes.length} sub={`${sold.length} en total`} icon={<I.CheckCircle />} tone="green" />
        <Stat label="Ganancia del mes" value={fmtMoney(stats.ganMes)} sub={`Capital en stock ${fmtMoney(stats.invertido)}`} icon={<I.Dollar />} tone={stats.ganMes >= 0 ? 'green' : 'red'} />
        <Stat label="Días promedio de venta" value={stats.promDias !== null ? `${stats.promDias} días` : '—'} sub={`${clients.length} clientes`} icon={<I.Clock />} tone="amber" />
      </div>

      <div className="grid-main mb-6">
        <Card title="Ventas de los últimos 6 meses" subtitle="Unidades vendidas y ganancia por mes">
          <div className="row" style={{ alignItems: 'flex-end', gap: 10, height: 180 }}>
            {stats.months.map(m => (
              <div key={m.key} className="grow center" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', gap: 6 }}
                title={`${fmtMonth(m.key)}: ${m.count} vendidos · ${fmtMoney(m.ganancia)}`}>
                <span className="small bold num">{m.count || ''}</span>
                <div style={{ height: `${(m.count / maxCount) * 120}px`, minHeight: 4, borderRadius: '6px 6px 2px 2px', background: m.key === thisMonth ? 'var(--primary)' : 'color-mix(in srgb, var(--primary) 45%, transparent)' }} />
                <span className="tiny faint">{fmtMonth(m.key).slice(0, 3)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Requieren atención" subtitle={`Más de ${ALERT_DAYS} días sin venderse`} bodyClassName={null}>
          {alerts.length ? (
            <div style={{ maxHeight: 230, overflowY: 'auto' }}>
              <table className="table"><tbody>
                {alerts.map(v => (
                  <tr key={v.id} className="clickable" onClick={() => setOpen(v.id)}>
                    <td><div className="bold truncate" style={{ maxWidth: 220 }}>{vehicleTitle(v)}</div><div className="tiny faint">{v.ubicacion || '—'}</div></td>
                    <td className="num"><Badge tone="red">{daysBetween(v.fechaIngreso, today())} días</Badge></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          ) : <Empty icon={<I.CheckCircle />} title="Todo en orden">No hay vehículos estancados.</Empty>}
        </Card>
      </div>

      <Card title="Últimas ventas" actions={<Link to="/vendidos" className="btn btn-ghost btn-sm">Ver todas <I.ChevronRight size={15} /></Link>} bodyClassName={null}>
        {recientes.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Vehículo</th><th className="hide-sm">Vendedor</th><th className="num">Venta</th><th className="num">Ganancia</th><th className="num hide-sm">Margen</th></tr></thead>
              <tbody>
                {recientes.map(v => {
                  const p = profit(v);
                  return (
                    <tr key={v.id} className="clickable" onClick={() => setOpen(v.id)}>
                      <td><div className="bold">{vehicleTitle(v)}</div><div className="tiny faint">{v.fechaVenta ? new Date(v.fechaVenta + 'T12:00').toLocaleDateString('es-AR') : '—'}</div></td>
                      <td className="hide-sm muted">{v.vendedor || '—'}</td>
                      <td className="num">{fmtMoney(v.precioVenta)}</td>
                      <td className={`num bold ${p.ganancia >= 0 ? 'text-success' : 'text-danger'}`}>{fmtMoney(p.ganancia)}</td>
                      <td className="num hide-sm">{p.pct.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={<I.Chart />} title="Todavía no hay ventas" action={<Link to="/catalogo" className="btn btn-secondary">Ir al catálogo</Link>}>Cuando marques un vehículo como vendido aparece acá.</Empty>}
      </Card>
      {open && <VehicleDetail vehicleId={open} onClose={() => setOpen(null)} />}
    </>
  );
}
