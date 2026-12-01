import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, setToken } from '../lib/api';
import { prepareLogo } from '../lib/images';
import { fmtDateTime } from '../lib/format';
import { useAuth } from '../context/auth';
import { useUi } from '../context/ui';
import { useTheme } from '../context/theme';
import { useData } from '../context/data';
import { Alert, Badge, Button, Card, Input, Modal, PageHeader, PageLoading, PasswordInput, Segmented, Select, Switch, Tabs } from '../components/ui';
import { MLConnectCard } from '../components/ml';
import { I } from '../components/icons';

// ── Concesionario: datos y logo ──
function TenantTab() {
  const { tenant, setTenant } = useAuth();
  const { toast, confirm } = useUi();
  const [f, setF] = useState({ nombre: tenant.nombre || '', direccion: tenant.direccion || '', telefono: tenant.telefono || '', email: tenant.email || '' });
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const ref = useRef(null);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));

  const save = async e => {
    e.preventDefault();
    if (!f.nombre.trim()) { toast.error('El nombre es obligatorio'); return; }
    setSaving(true);
    try { setTenant(await api.put('/tenant', f)); toast.success('Datos guardados'); }
    catch (err) { toast.error(err.message); }
    setSaving(false);
  };

  const uploadLogo = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoBusy(true);
    try { setTenant(await api.put('/tenant/logo', { logo: await prepareLogo(file) })); toast.success('Logo actualizado: ya lo ve todo el equipo'); }
    catch (err) { toast.error(err.message); }
    setLogoBusy(false);
  };
  const removeLogo = async () => {
    if (!(await confirm({ title: 'Quitar logo', message: 'Se va a volver a mostrar el ícono genérico.', confirmText: 'Quitar' }))) return;
    try { setTenant(await api.put('/tenant/logo', { logo: null })); toast.success('Logo quitado'); }
    catch (err) { toast.error(err.message); }
  };

  return (
    <div className="stack-lg">
      <Card title="Logo" subtitle="Aparece en el menú de todos los usuarios del concesionario y en los PDF (catálogo, simulaciones, ventas).">
        <div className="row wrap" style={{ gap: 20 }}>
          <div className="logo-preview">{tenant.logo ? <img src={tenant.logo} alt="Logo actual" /> : <I.Image size={32} className="faint" />}</div>
          <div className="stack-sm">
            <div className="row wrap">
              <Button variant="primary" onClick={() => ref.current?.click()} loading={logoBusy} icon={<I.Upload size={16} />}>{tenant.logo ? 'Cambiar logo' : 'Subir logo'}</Button>
              {tenant.logo && <Button variant="ghost" onClick={removeLogo}>Quitar</Button>}
            </div>
            <span className="small faint">PNG, JPG o WEBP. Recomendado: cuadrado, fondo transparente, al menos 256 × 256 px.</span>
          </div>
          <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={uploadLogo} />
        </div>
      </Card>
      <form onSubmit={save}>
        <Card title="Datos del concesionario" subtitle="Se usan en los encabezados de los documentos que entregás a clientes."
          footer={<Button type="submit" variant="primary" loading={saving}>Guardar cambios</Button>}>
          <div className="grid-2">
            <Input label="Nombre comercial" required value={f.nombre} onChange={e => set('nombre', e.target.value)} maxLength={120} />
            <Input label="Teléfono" type="tel" value={f.telefono} onChange={e => set('telefono', e.target.value)} maxLength={50} />
            <Input label="Email de contacto" type="email" value={f.email} onChange={e => set('email', e.target.value)} maxLength={255} />
            <Input label="Dirección" value={f.direccion} onChange={e => set('direccion', e.target.value)} maxLength={255} />
          </div>
        </Card>
      </form>
      <DemoDataCard />
    </div>
  );
}

// ── Datos de ejemplo: se cargan y se borran sin tocar los datos reales ──
function DemoDataCard() {
  const { toast, confirm } = useUi();
  const { reload } = useData();
  const [count, setCount] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/tenant/demo-data').then(setCount).catch(() => {}); }, []);
  const has = count && (count.vehiculos || count.clientes);

  const load = async () => {
    setBusy(true);
    try {
      const r = await api.post('/tenant/demo-data');
      setCount(r); await reload();
      toast.success(`Listo: se cargaron ${r.vehiculos} vehículos y ${r.clientes} clientes de ejemplo`);
    } catch (e) { toast.error(e.message); }
    setBusy(false);
  };
  const remove = async () => {
    if (!(await confirm({ title: 'Borrar datos de ejemplo', message: `Se borran ${count.vehiculos} vehículos (con sus ventas, gastos y fotos) y ${count.clientes} clientes de ejemplo. Tus datos reales no se tocan. No se puede deshacer.`, confirmText: 'Borrar datos de ejemplo', danger: true }))) return;
    setBusy(true);
    try {
      await api.del('/tenant/demo-data');
      setCount({ vehiculos: 0, clientes: 0 }); await reload();
      toast.success('Datos de ejemplo borrados');
    } catch (e) { toast.error(e.message); }
    setBusy(false);
  };

  return (
    <Card title="Datos de ejemplo" subtitle="Vehículos en stock, vendidos, ventas y clientes ficticios para probar el sistema. Se borran con un clic sin afectar tus datos reales.">
      <div className="row wrap" style={{ justifyContent: 'space-between', gap: 12 }}>
        <span className="small muted">
          {count === null ? 'Consultando…' : has
            ? <>Cargados: <b>{count.vehiculos}</b> vehículos y <b>{count.clientes}</b> clientes de ejemplo.</>
            : 'No hay datos de ejemplo cargados.'}
        </span>
        {has
          ? <Button variant="danger-soft" onClick={remove} loading={busy} icon={<I.Trash size={15} />}>Borrar datos de ejemplo</Button>
          : <Button variant="secondary" onClick={load} loading={busy} disabled={count === null} icon={<I.Sparkles size={15} />}>Cargar datos de ejemplo</Button>}
      </div>
    </Card>
  );
}

// ── Financiación: valores predeterminados del simulador ──
function FinanceTab() {
  const { tenant, setTenant } = useAuth();
  const { toast } = useUi();
  const toForm = fin => Object.fromEntries(Object.entries(fin).map(([k, v]) => [k, v === null || v === undefined ? '' : v]));
  const [f, setF] = useState(() => toForm(tenant.finance));
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const num = v => (v === '' ? null : Number(v));

  const save = async e => {
    e.preventDefault();
    setSaving(true);
    try {
      const t = await api.put('/tenant/finance', {
        ...f, tna: num(f.tna), cuotas: num(f.cuotas), anticipo_pct: num(f.anticipo_pct), quebranto_pct: num(f.quebranto_pct),
        prenda_pct: num(f.prenda_pct), gastos_otorgamiento: num(f.gastos_otorgamiento), gasto_mensual: num(f.gasto_mensual), cft_informado: num(f.cft_informado),
      });
      setTenant(t); setF(toForm(t.finance));
      toast.success('Valores predeterminados guardados');
    } catch (err) { toast.error(err.message); }
    setSaving(false);
  };

  return (
    <form onSubmit={save}>
      <Card title="Valores predeterminados de financiación"
        subtitle="El simulador arranca con estos valores. En cada simulación se pueden cambiar a mano sin modificar esta configuración."
        footer={<Button type="submit" variant="primary" loading={saving}>Guardar</Button>}>
        <div className="stack">
          <div className="grid-3">
            <Input label="Entidad financiera" value={f.entidad} onChange={e => set('entidad', e.target.value)} maxLength={120} placeholder="Ej: Banco / financiera" hint="Se muestra en el PDF" />
            <Input label="TNA" type="number" step="0.01" min="0" suffix="%" value={f.tna} onChange={e => set('tna', e.target.value)} placeholder="Ej: 45" />
            <Input label="Cantidad de cuotas" type="number" min="1" max="120" value={f.cuotas} onChange={e => set('cuotas', e.target.value)} />
            <Input label="Anticipo sugerido" type="number" step="0.1" min="0" max="100" suffix="%" value={f.anticipo_pct} onChange={e => set('anticipo_pct', e.target.value)} hint="Sobre el precio del vehículo" />
            <Input label="Quebranto" type="number" step="0.01" min="0" max="100" suffix="%" value={f.quebranto_pct} onChange={e => set('quebranto_pct', e.target.value)} hint="Sobre el monto financiado; se suma al capital" />
            <Input label="Prenda" type="number" step="0.01" min="0" max="100" suffix="%" value={f.prenda_pct} onChange={e => set('prenda_pct', e.target.value)} hint="Sobre el precio; se suma al capital" />
            <Input label="Gastos de otorgamiento" type="number" min="0" suffix="$" value={f.gastos_otorgamiento} onChange={e => set('gastos_otorgamiento', e.target.value)} hint="Monto fijo, se suma al capital" />
            <Input label="Gasto mensual (seguro / adm.)" type="number" min="0" suffix="$" value={f.gasto_mensual} onChange={e => set('gasto_mensual', e.target.value)} hint="Se agrega a cada cuota" />
            <Input label="CFTNA informado por la entidad" type="number" step="0.01" min="0" suffix="%" value={f.cft_informado} onChange={e => set('cft_informado', e.target.value)} hint="Opcional: referencia para mostrar junto al calculado" />
          </div>
          <Switch checked={f.prenda_incluida} onChange={v => set('prenda_incluida', v)} label="Incluir prenda por defecto" description="La mayoría de los créditos para autos usados son prendarios." />
          <Switch checked={f.iva_intereses} onChange={v => set('iva_intereses', v)} label="Aplicar IVA (21%) sobre los intereses" description="Corresponde cuando financia una entidad no bancaria o el propio concesionario." />
          <Alert tone="info">El CFT (costo financiero total) no se carga: se calcula en cada simulación a partir de la TNA, el quebranto, la prenda, los gastos y el IVA, como exige el BCRA.</Alert>
        </div>
      </Card>
    </form>
  );
}

// ── Usuarios ──
function UsersTab() {
  const { user } = useAuth();
  const { toast, confirm } = useUi();
  const [users, setUsers] = useState(null);
  const [inviting, setInviting] = useState(false);
  const [inv, setInv] = useState({ nombre: '', email: '', rol: 'vendedor' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [shareLink, setShareLink] = useState(null); // { nombre, link, kind }

  const load = () => api.get('/users').then(setUsers).catch(e => toast.error(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const invite = async () => {
    if (!inv.nombre.trim() || !inv.email.trim()) { setErr('Completá nombre y email'); return; }
    setBusy(true); setErr(null);
    try {
      const r = await api.post('/users/invite', inv);
      setInviting(false); setInv({ nombre: '', email: '', rol: 'vendedor' });
      if (r.emailSent) toast.success(`Invitación enviada a ${r.email}`);
      else if (r.link) setShareLink({ nombre: r.nombre, link: r.link, kind: 'invite' });
      else toast.warning('El usuario se creó pero no se pudo enviar el email. Reenviá la invitación.');
      load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const update = async (u, changes) => {
    try { await api.put(`/users/${u.id}`, changes); load(); toast.success('Usuario actualizado'); } catch (e) { toast.error(e.message); }
  };
  const resend = async u => {
    try {
      const r = await api.post(`/users/${u.id}/resend-invite`);
      if (r.emailSent) toast.success('Invitación reenviada');
      else if (r.link) setShareLink({ nombre: u.nombre, link: r.link, kind: 'invite' });
      else toast.error('No se pudo enviar el email');
    } catch (e) { toast.error(e.message); }
  };
  const accessLink = async u => {
    if (!(await confirm({ title: 'Generar enlace de acceso', message: `Se genera un enlace para que ${u.nombre} elija una contraseña nueva. Vence en 1 hora. Pasáselo solo a esa persona.`, confirmText: 'Generar enlace' }))) return;
    try { const r = await api.post(`/users/${u.id}/access-link`); setShareLink({ nombre: u.nombre, link: r.link, kind: 'reset' }); }
    catch (e) { toast.error(e.message); }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(shareLink.link); toast.success('Enlace copiado'); }
    catch { toast.error('No se pudo copiar: seleccioná el enlace y copialo a mano'); }
  };
  const remove = async u => {
    if (!(await confirm({ title: 'Eliminar usuario', message: `${u.nombre} va a perder el acceso. Su historial de actividad se conserva.`, confirmText: 'Eliminar', danger: true }))) return;
    try { await api.del(`/users/${u.id}`); load(); toast.success('Usuario eliminado'); } catch (e) { toast.error(e.message); }
  };
  const toggleActive = async u => {
    if (u.activo && !(await confirm({ title: 'Desactivar usuario', message: `${u.nombre} no va a poder ingresar y se cierran sus sesiones abiertas.`, confirmText: 'Desactivar', danger: true }))) return;
    update(u, { activo: !u.activo });
  };

  const tone = { activo: 'green', invitado: 'amber', inactivo: 'gray' };
  return (
    <Card title="Usuarios del concesionario" subtitle="Los usuarios nuevos reciben un enlace para elegir su propia contraseña."
      actions={<Button variant="primary" onClick={() => setInviting(true)} icon={<I.Plus size={16} />}>Invitar usuario</Button>} bodyClassName={null}>
      {!users ? <PageLoading /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th className="hide-sm">Último ingreso</th><th className="num">Acciones</th></tr></thead>
            <tbody>
              {users.map(u => {
                const me = u.id === user.id;
                return (
                  <tr key={u.id}>
                    <td><div className="bold">{u.nombre} {me && <Badge tone="blue">Vos</Badge>}</div><div className="tiny faint">{u.email}</div></td>
                    <td>
                      {me ? <span className="small">{u.rol === 'admin' ? 'Administrador' : 'Vendedor'}</span> : (
                        <select className="select" style={{ height: 32, width: 150 }} value={u.rol} onChange={e => update(u, { rol: e.target.value })} aria-label={`Rol de ${u.nombre}`}>
                          <option value="vendedor">Vendedor</option><option value="admin">Administrador</option>
                        </select>
                      )}
                    </td>
                    <td><Badge tone={tone[u.estado]} dot>{u.estado}</Badge></td>
                    <td className="hide-sm small muted">{u.last_login_at ? fmtDateTime(u.last_login_at) : 'Nunca'}</td>
                    <td className="num nowrap">
                      {!me && u.estado === 'invitado' && <Button size="sm" variant="ghost" onClick={() => resend(u)} icon={<I.Send size={14} />}>Reenviar</Button>}
                      {!me && u.estado === 'activo' && <Button size="sm" variant="ghost" onClick={() => accessLink(u)} aria-label="Enlace de acceso" title="Generar enlace para restablecer la contraseña" icon={<I.Link size={15} />} />}
                      {!me && u.estado !== 'invitado' && <Button size="sm" variant="ghost" onClick={() => toggleActive(u)}>{u.activo ? 'Desactivar' : 'Activar'}</Button>}
                      {!me && <Button size="sm" variant="ghost" onClick={() => remove(u)} aria-label="Eliminar" icon={<I.Trash size={15} />} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="card-body tiny faint" style={{ borderTop: '1px solid var(--border)' }}>
        <b>Administrador:</b> todo, incluidos usuarios, configuración y eliminar registros. <b>Vendedor:</b> carga y edita vehículos y clientes, usa las herramientas y la IA.
      </div>
      {inviting && (
        <Modal title="Invitar usuario" onClose={() => setInviting(false)} width={480}
          footer={<><Button onClick={() => setInviting(false)}>Cancelar</Button><Button variant="primary" onClick={invite} loading={busy} icon={<I.Send size={15} />}>Enviar invitación</Button></>}>
          <div className="stack">
            {err && <Alert tone="danger">{err}</Alert>}
            <Input label="Nombre y apellido" value={inv.nombre} onChange={e => setInv(o => ({ ...o, nombre: e.target.value }))} maxLength={120} />
            <Input label="Email" type="email" value={inv.email} onChange={e => setInv(o => ({ ...o, email: e.target.value }))} />
            <Select label="Rol" value={inv.rol} onChange={e => setInv(o => ({ ...o, rol: e.target.value }))} options={[{ value: 'vendedor', label: 'Vendedor' }, { value: 'admin', label: 'Administrador' }]} />
          </div>
        </Modal>
      )}
      {shareLink && (
        <Modal title={shareLink.kind === 'invite' ? 'Enlace de invitación' : 'Enlace de acceso'} onClose={() => setShareLink(null)} width={520}
          footer={<><Button onClick={() => setShareLink(null)}>Cerrar</Button><Button variant="primary" onClick={copyLink} icon={<I.Link size={15} />}>Copiar enlace</Button></>}>
          <div className="stack">
            <Alert tone="info">
              {shareLink.kind === 'invite'
                ? <>Pasale este enlace a <b>{shareLink.nombre}</b> (por WhatsApp, por ejemplo) para que elija su contraseña. Vence en 7 días.</>
                : <>Pasale este enlace a <b>{shareLink.nombre}</b> para que elija una contraseña nueva. Vence en 1 hora y sirve una sola vez.</>}
            </Alert>
            <input className="input" readOnly value={shareLink.link} onFocus={e => e.target.select()} aria-label="Enlace" />
          </div>
        </Modal>
      )}
    </Card>
  );
}

// ── Mi cuenta ──
function AccountTab() {
  const { user, setUser, logout } = useAuth();
  const { toast, confirm } = useUi();
  const { pref, setPref } = useTheme();
  const [nombre, setNombre] = useState(user.nombre);
  const [pw, setPw] = useState({ current: '', next: '', next2: '' });
  const [busy, setBusy] = useState(null);

  const saveName = async e => {
    e.preventDefault();
    setBusy('name');
    try { const r = await api.put('/auth/profile', { nombre }); setUser({ nombre: r.nombre }); toast.success('Nombre actualizado'); }
    catch (err) { toast.error(err.message); }
    setBusy(null);
  };
  const changePw = async e => {
    e.preventDefault();
    if (pw.next !== pw.next2) { toast.error('Las contraseñas nuevas no coinciden'); return; }
    setBusy('pw');
    try {
      const r = await api.put('/auth/password', { current_password: pw.current, new_password: pw.next });
      setToken(r.token);
      setPw({ current: '', next: '', next2: '' });
      toast.success('Contraseña actualizada. Se cerraron tus otras sesiones.');
    } catch (err) { toast.error(err.message); }
    setBusy(null);
  };
  const logoutAll = async () => {
    if (!(await confirm({ title: 'Cerrar todas las sesiones', message: 'Se cierra la sesión en todos los dispositivos, incluido este.', confirmText: 'Cerrar sesiones' }))) return;
    try { await api.post('/auth/logout-all'); logout(); } catch (err) { toast.error(err.message); }
  };

  return (
    <div className="stack-lg">
      <form onSubmit={saveName}>
        <Card title="Perfil" footer={<Button type="submit" variant="primary" loading={busy === 'name'}>Guardar</Button>}>
          <div className="grid-2">
            <Input label="Nombre y apellido" value={nombre} onChange={e => setNombre(e.target.value)} maxLength={120} />
            <Input label="Email" value={user.email} disabled hint="Para cambiarlo, pedíselo a un administrador." />
          </div>
        </Card>
      </form>
      <Card title="Apariencia" subtitle="Elegí cómo se ve el sistema en este dispositivo.">
        <Segmented value={pref} onChange={setPref} options={[
          { value: 'light', label: 'Claro', icon: <I.Sun size={15} /> },
          { value: 'dark', label: 'Oscuro', icon: <I.Moon size={15} /> },
          { value: 'system', label: 'Según el sistema', icon: <I.Monitor size={15} /> },
        ]} />
      </Card>
      <form onSubmit={changePw}>
        <Card title="Cambiar contraseña" footer={<Button type="submit" variant="primary" loading={busy === 'pw'} disabled={!pw.current || !pw.next}>Cambiar contraseña</Button>}>
          <input type="email" autoComplete="username" value={user.email} readOnly hidden />
          <div className="grid-3">
            <PasswordInput label="Contraseña actual" value={pw.current} onChange={v => setPw(o => ({ ...o, current: v }))} />
            <PasswordInput label="Nueva contraseña" value={pw.next} onChange={v => setPw(o => ({ ...o, next: v }))} showStrength autoComplete="new-password" />
            <PasswordInput label="Repetí la nueva" value={pw.next2} onChange={v => setPw(o => ({ ...o, next2: v }))} autoComplete="new-password" />
          </div>
        </Card>
      </form>
      <Card title="Seguridad" subtitle="Si perdiste un dispositivo o creés que alguien usó tu cuenta.">
        <Button variant="danger-soft" onClick={logoutAll} icon={<I.Logout size={16} />}>Cerrar sesión en todos los dispositivos</Button>
      </Card>
    </div>
  );
}

const TABS = [
  { value: 'concesionario', label: 'Concesionario', icon: <I.Store size={16} /> },
  { value: 'financiacion', label: 'Financiación', icon: <I.Bank size={16} /> },
  { value: 'usuarios', label: 'Usuarios', icon: <I.Users size={16} /> },
  { value: 'integraciones', label: 'Integraciones', icon: <I.Link size={16} /> },
  { value: 'cuenta', label: 'Mi cuenta', icon: <I.User size={16} /> },
];

export default function Settings({ section }) {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const { toast } = useUi();
  const tab = section || params.get('tab') || 'concesionario';

  // Vuelta desde la autorización de MercadoLibre
  useEffect(() => {
    const ml = params.get('ml');
    if (!ml) return;
    if (ml === 'conectado') toast.success(`Cuenta de MercadoLibre conectada${params.get('ml_user') ? ` (${params.get('ml_user')})` : ''}`);
    else toast.error('No se pudo conectar la cuenta de MercadoLibre. Probá de nuevo.');
    setParams({ tab: 'integraciones' }, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHeader title={isAdmin && !section ? 'Configuración' : 'Mi cuenta'} subtitle={isAdmin && !section ? 'Datos del concesionario, equipo e integraciones' : 'Tu perfil y seguridad'} />
      {isAdmin && !section && <Tabs value={tab} onChange={v => setParams({ tab: v }, { replace: true })} tabs={TABS} />}
      {tab === 'concesionario' && <TenantTab />}
      {tab === 'financiacion' && <FinanceTab />}
      {tab === 'usuarios' && <UsersTab />}
      {tab === 'integraciones' && <MLConnectCard />}
      {tab === 'cuenta' && <AccountTab />}
    </>
  );
}
