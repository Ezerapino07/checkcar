import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { I } from './icons';
import { useAuth } from '../context/auth';
import { useTheme } from '../context/theme';
import { useData } from '../context/data';
import { useClickOutside, Button, PageLoading, Alert } from './ui';
import { initials, daysBetween, today } from '../lib/format';
import { ALERT_DAYS } from '../lib/vehicle';

const NAV = [
  { group: 'Gestión', items: [
    { to: '/', label: 'Inicio', icon: I.Home, end: true },
    { to: '/catalogo', label: 'Catálogo', icon: I.Car },
    { to: '/vendidos', label: 'Vendidos', icon: I.CheckCircle },
    { to: '/ventas', label: 'Reportes de ventas', icon: I.Chart },
    { to: '/clientes', label: 'Clientes', icon: I.Users },
    { to: '/actividad', label: 'Actividad', icon: I.Activity },
  ] },
  { group: 'Inteligencia', items: [
    { to: '/asistente', label: 'Asistente IA', icon: I.Sparkles },
  ] },
  { group: 'Herramientas', items: [
    { to: '/herramientas/financiacion', label: 'Simulador de financiación', icon: I.Bank },
    { to: '/herramientas/cotizador', label: 'Cotizador', icon: I.Tag },
    { to: '/herramientas/patentes', label: 'Calculadora de patentes', icon: I.Calculator },
    { to: '/herramientas/transferencia', label: 'Costo de transferencia', icon: I.Transfer },
  ] },
];

export function BrandMark({ tenant, size = 36 }) {
  return (
    <div className="brand-logo" style={{ width: size, height: size }}>
      {tenant?.logo ? <img src={tenant.logo} alt={`Logo de ${tenant.nombre}`} /> : <I.Check size={size * 0.55} strokeWidth={3} />}
    </div>
  );
}

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  return (
    <Button variant="ghost" onClick={toggle} aria-label={resolved === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'}
      title={resolved === 'dark' ? 'Modo claro' : 'Modo oscuro'} icon={resolved === 'dark' ? <I.Sun /> : <I.Moon />} />
  );
}

function UserMenu() {
  const { user, logout, isAdmin } = useAuth();
  const { pref, setPref } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(ref, close, open);
  const go = path => { setOpen(false); navigate(path); };

  return (
    <div className="dropdown" ref={ref}>
      <button className="user-chip" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}>
        <span className="avatar">{initials(user?.nombre)}</span>
        <span className="grow">
          <span className="bold truncate" style={{ display: 'block', fontSize: 13 }}>{user?.nombre}</span>
          <span className="tiny faint">{isAdmin ? 'Administrador' : 'Vendedor'}</span>
        </span>
        <I.ChevronUpDown size={16} className="faint" />
      </button>
      {open && (
        <div className="dropdown-menu" role="menu">
          <div className="tiny faint truncate" style={{ padding: '4px 10px 8px' }}>{user?.email}</div>
          <button className="dropdown-item" onClick={() => go('/configuracion/cuenta')}><I.User size={16} /> Mi cuenta</button>
          {isAdmin && <button className="dropdown-item" onClick={() => go('/configuracion')}><I.Settings size={16} /> Configuración</button>}
          <div className="dropdown-sep" />
          <div className="tiny faint" style={{ padding: '2px 10px 6px' }}>Tema</div>
          {[['light', 'Claro', I.Sun], ['dark', 'Oscuro', I.Moon], ['system', 'Según el sistema', I.Monitor]].map(([v, l, Icon]) => (
            <button key={v} className="dropdown-item" onClick={() => setPref(v)}>
              <Icon size={16} /> {l} {pref === v && <I.Check size={15} style={{ marginLeft: 'auto', color: 'var(--primary)' }} />}
            </button>
          ))}
          <div className="dropdown-sep" />
          <button className="dropdown-item danger" onClick={logout}><I.Logout size={16} /> Cerrar sesión</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { tenant, isAdmin } = useAuth();
  const { stock, status, error, reload } = useData();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0); }, [location.pathname]);

  const alerts = stock.filter(v => v.fechaIngreso && daysBetween(v.fechaIngreso, today()) >= ALERT_DAYS).length;
  const current = NAV.flatMap(g => g.items).find(i => (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to)));
  const pageName = current?.label || (location.pathname.startsWith('/configuracion') ? 'Configuración' : '');

  return (
    <div className="app">
      {menuOpen && <div className="sidebar-overlay" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar${menuOpen ? ' open' : ''}`} aria-label="Navegación principal">
        <div className="sidebar-brand">
          <BrandMark tenant={tenant} />
          <div className="grow">
            <div className="brand-name truncate" title={tenant?.nombre}>{tenant?.nombre || 'CheckCar'}</div>
            <div className="brand-sub">Gestión de concesionario</div>
          </div>
        </div>
        <nav className="sidebar-nav">
          {NAV.map(g => (
            <div key={g.group}>
              <div className="nav-group">{g.group}</div>
              {g.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                  <Icon /> {label}
                  {to === '/' && alerts > 0 && <span className="count" title={`${alerts} vehículos con más de ${ALERT_DAYS} días en stock`}>{alerts}</span>}
                </NavLink>
              ))}
            </div>
          ))}
          {isAdmin && (
            <>
              <div className="nav-group">Cuenta</div>
              <NavLink to="/configuracion" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}><I.Settings /> Configuración</NavLink>
            </>
          )}
        </nav>
        <div className="sidebar-footer"><UserMenu /></div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Button variant="ghost" className="menu-btn" onClick={() => setMenuOpen(true)} aria-label="Abrir menú" icon={<I.Menu />} />
          <div className="bold grow truncate">{pageName}</div>
          <ThemeToggle />
        </header>
        <main className="content" id="contenido">
          {status === 'loading' ? <PageLoading />
            : status === 'error' ? (
              <Alert tone="danger">
                No se pudieron cargar los datos: {error}{' '}
                <Button size="sm" onClick={reload} className="mt-2">Reintentar</Button>
              </Alert>
            ) : <Outlet />}
        </main>
      </div>
    </div>
  );
}
