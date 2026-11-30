import { lazy, Suspense, Component } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/auth';
import { DataProvider } from './context/data';
import Layout from './components/Layout';
import { PageLoading, Alert, Button } from './components/ui';
import { Login, Register, ForgotPassword, ResetPassword, VerifyEmail, AcceptInvite } from './pages/auth/AuthPages';

// Cada pantalla se descarga recién cuando se usa: la app inicial carga más rápido
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Vehicles = lazy(() => import('./pages/Vehicles'));
const Sold = lazy(() => import('./pages/Sold'));
const Sales = lazy(() => import('./pages/Sales'));
const Clients = lazy(() => import('./pages/Clients'));
const Activity = lazy(() => import('./pages/Activity'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Settings = lazy(() => import('./pages/Settings'));
const Financing = lazy(() => import('./pages/tools/Financing'));
const Quoter = lazy(() => import('./pages/tools/Quoter'));
const Patents = lazy(() => import('./pages/tools/Patents'));
const Transfer = lazy(() => import('./pages/tools/Transfer'));

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('Error de interfaz:', error, info); }
  render() {
    if (this.state.error) {
      return (
        <div className="content">
          <Alert tone="danger">
            Algo salió mal al mostrar esta pantalla.{' '}
            <Button size="sm" onClick={() => window.location.reload()}>Recargar</Button>
          </Alert>
        </div>
      );
    }
    return this.props.children;
  }
}

function Private({ children }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageLoading />;
  if (status === 'error') return <div className="content"><Alert tone="danger">No se pudo conectar con el servidor. <Button size="sm" onClick={() => window.location.reload()}>Reintentar</Button></Alert></div>;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function PublicOnly({ children }) {
  const { status } = useAuth();
  if (status === 'loading') return <PageLoading />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return children;
}

function AdminOnly({ children }) {
  const { isAdmin } = useAuth();
  return isAdmin ? children : <Navigate to="/configuracion/cuenta" replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
          <Route path="/registro" element={<PublicOnly><Register /></PublicOnly>} />
          <Route path="/olvide-contrasena" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
          <Route path="/restablecer-contrasena" element={<ResetPassword />} />
          <Route path="/verificar-email" element={<VerifyEmail />} />
          <Route path="/aceptar-invitacion" element={<AcceptInvite />} />

          <Route element={<Private><DataProvider><Layout /></DataProvider></Private>}>
            <Route index element={<Dashboard />} />
            <Route path="catalogo" element={<Vehicles />} />
            <Route path="vendidos" element={<Sold />} />
            <Route path="ventas" element={<Sales />} />
            <Route path="clientes" element={<Clients />} />
            <Route path="actividad" element={<Activity />} />
            <Route path="asistente" element={<Assistant />} />
            <Route path="herramientas/financiacion" element={<Financing />} />
            <Route path="herramientas/cotizador" element={<Quoter />} />
            <Route path="herramientas/patentes" element={<Patents />} />
            <Route path="herramientas/transferencia" element={<Transfer />} />
            <Route path="configuracion/cuenta" element={<Settings section="cuenta" />} />
            <Route path="configuracion" element={<AdminOnly><Settings /></AdminOnly>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
