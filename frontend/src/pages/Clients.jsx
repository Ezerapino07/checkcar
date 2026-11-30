import { useMemo, useState } from 'react';
import { useData } from '../context/data';
import { useAuth } from '../context/auth';
import { useUi } from '../context/ui';
import { api } from '../lib/api';
import { exportCsv } from '../lib/export';
import { vehicleTitle } from '../lib/vehicle';
import { Alert, Badge, Button, Card, Empty, Input, Modal, PageHeader, SearchInput, Select, Textarea } from '../components/ui';
import { I } from '../components/icons';
import { initials } from '../lib/format';

function ClientForm({ client, onClose, onSaved }) {
  const { vehicles } = useData();
  const [f, setF] = useState(client || { nombre: '', telefono: '', email: '', dni: '', direccion: '', vehiculoId: '', notas: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));

  const save = async () => {
    if (!f.nombre.trim()) { setError('Ingresá el nombre del cliente'); return; }
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) { setError('El email no es válido'); return; }
    setSaving(true); setError(null);
    const body = { ...f, vehiculo_id: f.vehiculoId ? Number(f.vehiculoId) : null };
    try {
      if (client?.id) await api.put(`/clients/${client.id}`, body);
      else await api.post('/clients', body);
      onSaved();
    } catch (e) { setError(e.message); setSaving(false); }
  };

  return (
    <Modal title={client?.id ? 'Editar cliente' : 'Nuevo cliente'} onClose={onClose} width={560}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" onClick={save} loading={saving}>{client?.id ? 'Guardar' : 'Agregar cliente'}</Button></>}>
      <div className="stack">
        {error && <Alert tone="danger">{error}</Alert>}
        <Input label="Nombre y apellido" required value={f.nombre} onChange={e => set('nombre', e.target.value)} maxLength={255} />
        <div className="grid-2">
          <Input label="Teléfono" type="tel" value={f.telefono} onChange={e => set('telefono', e.target.value)} maxLength={50} />
          <Input label="DNI / CUIT" value={f.dni} onChange={e => set('dni', e.target.value)} maxLength={20} />
        </div>
        <Input label="Email" type="email" value={f.email} onChange={e => set('email', e.target.value)} maxLength={255} />
        <Input label="Dirección" value={f.direccion} onChange={e => set('direccion', e.target.value)} maxLength={500} />
        <Select label="Vehículo comprado" value={f.vehiculoId} onChange={e => set('vehiculoId', e.target.value)} placeholder="Ninguno"
          options={vehicles.map(v => ({ value: String(v.id), label: `${vehicleTitle(v)}${v.patente ? ` · ${v.patente}` : ''}${v.vendido ? '' : ' (en stock)'}` }))} />
        <Textarea label="Notas" value={f.notas} onChange={e => set('notas', e.target.value)} maxLength={5000} />
      </div>
    </Modal>
  );
}

export default function Clients() {
  const { clients, vehicles, reloadClients, reloadVehicles } = useData();
  const { isAdmin } = useAuth();
  const { confirm, toast } = useUi();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return clients.filter(c => !s || [c.nombre, c.telefono, c.email, c.dni].some(x => (x || '').toLowerCase().includes(s)));
  }, [clients, q]);
  const vehiculo = c => vehicles.find(v => String(v.id) === c.vehiculoId);

  const del = async c => {
    if (!(await confirm({ title: 'Eliminar cliente', message: `Se va a eliminar a ${c.nombre}. Los vehículos que compró quedan sin comprador asignado.`, confirmText: 'Eliminar', danger: true }))) return;
    try { await api.del(`/clients/${c.id}`); await Promise.all([reloadClients(), reloadVehicles()]); toast.success('Cliente eliminado'); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader title="Clientes" subtitle={`${clients.length} cliente${clients.length === 1 ? '' : 's'}`}
        actions={<>
          <Button onClick={() => exportCsv(list, [
            { label: 'Nombre', key: 'nombre' }, { label: 'Teléfono', key: 'telefono' }, { label: 'Email', key: 'email' },
            { label: 'DNI', key: 'dni' }, { label: 'Dirección', key: 'direccion' }, { label: 'Vehículo', get: c => (vehiculo(c) ? vehicleTitle(vehiculo(c)) : '') },
            { label: 'Notas', key: 'notas' },
          ], 'clientes')} icon={<I.Download size={16} />} disabled={!list.length}>Excel</Button>
          <Button variant="primary" onClick={() => setEditing({})} icon={<I.Plus size={16} />}>Nuevo cliente</Button>
        </>} />
      <Card bodyClassName={null}>
        <div className="card-body" style={{ paddingBottom: 14 }}><SearchInput value={q} onChange={setQ} placeholder="Buscar por nombre, teléfono, email o DNI…" /></div>
        {list.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Cliente</th><th className="hide-sm">Contacto</th><th className="hide-sm">DNI</th><th>Vehículo</th><th className="num">Acciones</th></tr></thead>
              <tbody>
                {list.map(c => {
                  const v = vehiculo(c);
                  return (
                    <tr key={c.id}>
                      <td><div className="row"><span className="avatar">{initials(c.nombre)}</span><div><div className="bold">{c.nombre}</div>{c.direccion && <div className="tiny faint truncate" style={{ maxWidth: 220 }}>{c.direccion}</div>}</div></div></td>
                      <td className="hide-sm">
                        {c.telefono && <div><a href={`https://wa.me/${c.telefono.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">{c.telefono}</a></div>}
                        {c.email && <div className="tiny"><a href={`mailto:${c.email}`}>{c.email}</a></div>}
                        {!c.telefono && !c.email && <span className="faint">—</span>}
                      </td>
                      <td className="hide-sm muted">{c.dni || '—'}</td>
                      <td>{v ? <Badge tone="blue">{vehicleTitle(v)}</Badge> : <span className="faint">—</span>}</td>
                      <td className="num nowrap">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(c)} aria-label="Editar" icon={<I.Edit size={15} />} />
                        {isAdmin && <Button size="sm" variant="ghost" onClick={() => del(c)} aria-label="Eliminar" icon={<I.Trash size={15} />} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={<I.Users />} title={clients.length ? 'Sin resultados' : 'Todavía no hay clientes'}
          action={!clients.length && <Button variant="primary" onClick={() => setEditing({})} icon={<I.Plus size={16} />}>Agregar cliente</Button>}>
          {clients.length ? 'Probá con otra búsqueda.' : 'Registrá a tus compradores para tener su contacto a mano.'}</Empty>}
      </Card>
      {editing && <ClientForm client={editing.id ? editing : null} onClose={() => setEditing(null)}
        onSaved={async () => { setEditing(null); await Promise.all([reloadClients(), reloadVehicles()]); toast.success('Cliente guardado'); }} />}
    </>
  );
}
