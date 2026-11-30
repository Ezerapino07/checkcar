import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { fmtDateTime, initials } from '../lib/format';
import { Alert, Card, Empty, PageHeader, PageLoading, SearchInput } from '../components/ui';
import { I } from '../components/icons';

const ICON = { vehicle: I.Car, client: I.Users, auth: I.Lock, user: I.User, tenant: I.Settings, publication: I.Store, ml: I.Store };

export default function Activity() {
  const [log, setLog] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => { api.get('/activity?limit=500').then(setLog).catch(e => setError(e.message)); }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (log || []).filter(l => !s || (l.action || '').toLowerCase().includes(s) || (l.user_name || '').toLowerCase().includes(s));
  }, [log, q]);

  // Agrupa por día
  const groups = useMemo(() => {
    const g = [];
    for (const l of list) {
      const day = new Date(l.created_at).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
      if (!g.length || g[g.length - 1].day !== day) g.push({ day, items: [] });
      g[g.length - 1].items.push(l);
    }
    return g;
  }, [list]);

  return (
    <>
      <PageHeader title="Actividad" subtitle="Registro de todo lo que hace el equipo en el sistema" />
      <Card className="mb-4"><SearchInput value={q} onChange={setQ} placeholder="Buscar por acción o usuario…" /></Card>
      {error ? <Alert tone="danger">{error}</Alert> : !log ? <PageLoading /> : !list.length ? <Card><Empty icon={<I.Activity />} title="Sin actividad" /></Card> : (
        <div className="stack-lg">
          {groups.map(g => (
            <div key={g.day}>
              <div className="section-title" style={{ textTransform: 'capitalize' }}>{g.day}</div>
              <Card bodyClassName={null}>
                {g.items.map((l, i) => {
                  const Icon = ICON[l.entity_type] || I.Activity;
                  return (
                    <div key={l.id} className="row" style={{ padding: '12px 18px', borderTop: i ? '1px solid var(--border)' : 0, alignItems: 'flex-start' }}>
                      <span className="stat-icon tone-gray" style={{ width: 32, height: 32 }}><Icon size={16} /></span>
                      <div className="grow">
                        <div style={{ fontSize: 13 }}>{l.action}</div>
                        <div className="tiny faint row" style={{ gap: 6 }}>
                          {l.user_name && <><span className="avatar" style={{ width: 16, height: 16, fontSize: 8 }}>{initials(l.user_name)}</span>{l.user_name} ·</>}
                          {fmtDateTime(l.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </Card>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
