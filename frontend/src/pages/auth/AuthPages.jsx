import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../context/auth';
import { Alert, Button, Input, PasswordInput, PageLoading } from '../../components/ui';
import { I } from '../../components/icons';
import { ThemeToggle } from '../../components/Layout';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_RULES = 'Mínimo 8 caracteres, con letras y números. Evitá contraseñas comunes.';

function localPasswordError(pw) {
  if (!pw || pw.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'La contraseña debe combinar letras y números';
  return null;
}

function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <div className="row" style={{ gap: 12, position: 'relative', zIndex: 1 }}>
          <div className="brand-logo" style={{ width: 40, height: 40 }}><I.Check size={22} strokeWidth={3} /></div>
          <span style={{ fontWeight: 700, fontSize: 18, color: '#fff' }}>CheckCar</span>
        </div>
        <div className="stack-lg" style={{ position: 'relative', zIndex: 1 }}>
          <h2>Todo tu concesionario, en un solo lugar.</h2>
          {[
            [I.Car, 'Stock, fotos, gastos y rentabilidad de cada unidad'],
            [I.Bank, 'Simulador de financiación con CFT y PDF para el cliente'],
            [I.Sparkles, 'Asistente con IA y publicación en MercadoLibre'],
            [I.Shield, 'Datos aislados por concesionario y acceso por roles'],
          ].map(([Icon, text]) => <div key={text} className="auth-feature"><Icon /> {text}</div>)}
        </div>
        <div className="tiny" style={{ color: '#94a3b8', position: 'relative', zIndex: 1 }}>© {new Date().getFullYear()} CheckCar</div>
      </aside>
      <main className="auth-main">
        <div className="auth-theme"><ThemeToggle /></div>
        <div className="auth-card">
          <h1 className="auth-title">{title}</h1>
          {subtitle && <p className="muted mt-1 mb-6">{subtitle}</p>}
          {children}
          {footer && <div className="small muted center mt-6">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

// ── Ingreso ──
export function Login() {
  const { startSession, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [unverified, setUnverified] = useState(false);
  const [info, setInfo] = useState(location.state?.message || (params.get('ml') ? null : notice));

  const submit = async e => {
    e.preventDefault();
    setError(null); setInfo(null); setUnverified(false);
    if (!email || !password) { setError('Ingresá tu email y contraseña'); return; }
    setLoading(true);
    try {
      const session = await api.post('/auth/login', { email, password }, { auth: false });
      startSession(session);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
      setUnverified(err.code === 'EMAIL_NOT_VERIFIED');
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    try {
      const r = await api.post('/auth/resend-verification', { email }, { auth: false });
      setUnverified(false); setError(null); setInfo(r.message);
    } catch (err) { setError(err.message); }
  };

  return (
    <AuthShell title="Ingresá a tu cuenta" subtitle="Bienvenido de nuevo. Ingresá con tu email y contraseña."
      footer={<>¿Todavía no tenés cuenta? <Link to="/registro">Registrá tu concesionario</Link></>}>
      <form className="stack" onSubmit={submit} noValidate>
        {info && <Alert tone="info">{info}</Alert>}
        {error && (
          <Alert tone="danger">
            {error}
            {unverified && <div className="mt-2"><Button size="sm" onClick={resend} icon={<I.Mail size={15} />}>Reenviar email de confirmación</Button></div>}
          </Alert>
        )}
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="nombre@concesionario.com" autoFocus />
        <PasswordInput value={password} onChange={setPassword} />
        <div className="right small"><Link to="/olvide-contrasena">¿Olvidaste tu contraseña?</Link></div>
        <Button type="submit" variant="primary" size="lg" block loading={loading}>Ingresar</Button>
      </form>
    </AuthShell>
  );
}

// ¿El servidor envía emails? (null mientras carga). Sin email, el registro activa la cuenta al momento.
let emailOptions = null;
function useEmailEnabled() {
  const [enabled, setEnabled] = useState(emailOptions?.emailEnabled ?? null);
  useEffect(() => {
    if (emailOptions) return;
    api.get('/auth/options', { auth: false })
      .then(o => { emailOptions = o; setEnabled(o.emailEnabled); })
      .catch(() => {});
  }, []);
  return enabled;
}

// ── Registro ──
export function Register() {
  const [f, setF] = useState({ concesionario: '', nombre: '', email: '', password: '', password2: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const emailEnabled = useEmailEnabled();
  const set = (k, v) => { setF(o => ({ ...o, [k]: v })); setErrors(e => ({ ...e, [k]: null })); };

  const submit = async e => {
    e.preventDefault();
    const errs = {};
    if (!f.concesionario.trim()) errs.concesionario = 'Ingresá el nombre del concesionario';
    if (!f.nombre.trim()) errs.nombre = 'Ingresá tu nombre';
    if (!EMAIL_RE.test(f.email.trim())) errs.email = 'Ingresá un email válido';
    errs.password = localPasswordError(f.password);
    if (f.password !== f.password2) errs.password2 = 'Las contraseñas no coinciden';
    Object.keys(errs).forEach(k => !errs[k] && delete errs[k]);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true); setError(null);
    try {
      const r = await api.post('/auth/register', {
        concesionario: f.concesionario, nombre: f.nombre, email: f.email, password: f.password,
      }, { auth: false });
      // Modo sin email: la cuenta ya está activa y el servidor devuelve la sesión
      if (r.verified && r.token) { startSession(r); navigate('/', { replace: true }); return; }
      setDone(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (done) return <CheckInbox email={done.email} emailSent={done.emailSent} />;

  return (
    <AuthShell title="Creá tu cuenta" subtitle={emailEnabled === false ? 'Registrá tu concesionario y empezá a usarlo al instante.' : 'Registrá tu concesionario. Te vamos a enviar un email para confirmar la cuenta.'}
      footer={<>¿Ya tenés cuenta? <Link to="/login">Ingresá</Link></>}>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <Input label="Nombre del concesionario" value={f.concesionario} onChange={e => set('concesionario', e.target.value)} error={errors.concesionario} placeholder="Ej: Automotores López" autoFocus maxLength={120} />
        <Input label="Tu nombre y apellido" autoComplete="name" value={f.nombre} onChange={e => set('nombre', e.target.value)} error={errors.nombre} maxLength={120} />
        <Input label="Email" type="email" autoComplete="email" value={f.email} onChange={e => set('email', e.target.value)} error={errors.email} hint={emailEnabled === false ? 'Usá un email real: es tu usuario para ingresar.' : 'Usá un email real: ahí vas a recibir el enlace de confirmación.'} />
        <PasswordInput label="Contraseña" value={f.password} onChange={v => set('password', v)} showStrength autoComplete="new-password" error={errors.password} hint={PASSWORD_RULES} />
        <PasswordInput label="Repetí la contraseña" value={f.password2} onChange={v => set('password2', v)} autoComplete="new-password" error={errors.password2} />
        <Button type="submit" variant="primary" size="lg" block loading={loading}>Crear cuenta</Button>
      </form>
    </AuthShell>
  );
}

function CheckInbox({ email, emailSent }) {
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);
  const resend = async () => {
    setLoading(true);
    try { setMsg({ tone: 'success', text: (await api.post('/auth/resend-verification', { email }, { auth: false })).message }); }
    catch (err) { setMsg({ tone: 'danger', text: err.message }); }
    setLoading(false);
  };
  return (
    <AuthShell title="Revisá tu email" footer={<Link to="/login">Volver al inicio de sesión</Link>}>
      <div className="stack">
        <div className="empty-icon tone-blue" style={{ margin: 0 }}><I.Mail /></div>
        {emailSent === false
          ? <Alert tone="warning">Tu cuenta se creó, pero no pudimos enviar el email de confirmación. Probá reenviarlo en unos minutos.</Alert>
          : <p className="muted" style={{ lineHeight: 1.6 }}>Te enviamos un enlace de confirmación a <b style={{ color: 'var(--text)' }}>{email}</b>. Abrilo para activar tu cuenta. Si no lo ves, revisá la carpeta de spam o promociones.</p>}
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Button onClick={resend} loading={loading} icon={<I.Refresh size={16} />}>Reenviar email</Button>
      </div>
    </AuthShell>
  );
}

// ── Confirmación de email ──
export function VerifyEmail() {
  const [params] = useSearchParams();
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: 'loading' });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return; // el token es de un solo uso: evitar doble llamada en modo estricto
    ran.current = true;
    const token = params.get('token');
    if (!token) { setState({ status: 'error', message: 'El enlace está incompleto.' }); return; }
    api.post('/auth/verify-email', { token }, { auth: false })
      .then(session => { startSession(session); setState({ status: 'ok' }); setTimeout(() => navigate('/', { replace: true }), 1500); })
      .catch(err => setState({ status: 'error', message: err.message }));
  }, [params, startSession, navigate]);

  if (state.status === 'loading') return <PageLoading />;
  return (
    <AuthShell title={state.status === 'ok' ? '¡Email confirmado!' : 'No pudimos confirmar tu email'}
      footer={<Link to="/login">Ir al inicio de sesión</Link>}>
      {state.status === 'ok'
        ? <Alert tone="success">Tu cuenta está activa. Te estamos llevando al sistema…</Alert>
        : <Alert tone="danger">{state.message} Podés pedir un enlace nuevo desde el inicio de sesión.</Alert>}
    </AuthShell>
  );
}

// ── Olvidé mi contraseña ──
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const submit = async e => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) { setMsg({ tone: 'danger', text: 'Ingresá un email válido' }); return; }
    setLoading(true);
    try {
      const r = await api.post('/auth/forgot-password', { email }, { auth: false });
      setMsg({ tone: r.noEmail ? 'info' : 'success', text: r.message });
    }
    catch (err) { setMsg({ tone: 'danger', text: err.message }); }
    setLoading(false);
  };
  return (
    <AuthShell title="Restablecer contraseña" subtitle="Ingresá el email de tu cuenta y te enviamos un enlace para elegir una contraseña nueva."
      footer={<Link to="/login">Volver al inicio de sesión</Link>}>
      <form className="stack" onSubmit={submit} noValidate>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} autoFocus />
        <Button type="submit" variant="primary" size="lg" block loading={loading}>Enviar enlace</Button>
      </form>
    </AuthShell>
  );
}

// Formulario común para elegir contraseña con un token (recuperación o invitación)
function SetPasswordForm({ type, endpoint, title, subtitle, submitText, onDone }) {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [info, setInfo] = useState({ status: 'loading' });
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) { setInfo({ status: 'invalid', message: 'El enlace está incompleto.' }); return; }
    api.get(`/auth/token-info?type=${type}&token=${encodeURIComponent(token)}`, { auth: false })
      .then(d => setInfo({ status: 'ok', ...d }))
      .catch(e => setInfo({ status: 'invalid', message: e.message }));
  }, [token, type]);

  const submit = async e => {
    e.preventDefault();
    const local = localPasswordError(pw) || (pw !== pw2 ? 'Las contraseñas no coinciden' : null);
    if (local) { setErr(local); return; }
    setLoading(true); setErr(null);
    try { onDone(await api.post(endpoint, { token, password: pw }, { auth: false })); }
    catch (e2) { setErr(e2.message); setLoading(false); }
  };

  if (info.status === 'loading') return <PageLoading />;
  if (info.status === 'invalid') {
    return (
      <AuthShell title="Enlace no válido" footer={<Link to="/login">Volver al inicio de sesión</Link>}>
        <Alert tone="danger">{info.message}</Alert>
        {type === 'reset_password' && <Link to="/olvide-contrasena" className="btn btn-primary btn-block mt-4">Pedir un enlace nuevo</Link>}
      </AuthShell>
    );
  }
  return (
    <AuthShell title={title} subtitle={subtitle(info)}>
      <form className="stack" onSubmit={submit} noValidate>
        {err && <Alert tone="danger">{err}</Alert>}
        <input type="email" autoComplete="username" value={info.email} readOnly hidden />
        <PasswordInput label="Nueva contraseña" value={pw} onChange={setPw} showStrength autoComplete="new-password" hint={PASSWORD_RULES} autoFocus />
        <PasswordInput label="Repetí la contraseña" value={pw2} onChange={setPw2} autoComplete="new-password" />
        <Button type="submit" variant="primary" size="lg" block loading={loading}>{submitText}</Button>
      </form>
    </AuthShell>
  );
}

export function ResetPassword() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  return (
    <SetPasswordForm type="reset_password" endpoint="/auth/reset-password" title="Elegí una contraseña nueva"
      subtitle={i => `Para la cuenta ${i.email}. Al cambiarla se cierran las sesiones abiertas.`} submitText="Guardar contraseña"
      onDone={r => { logout(); navigate('/login', { replace: true, state: { message: r.message } }); }} />
  );
}

export function AcceptInvite() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  return (
    <SetPasswordForm type="invite" endpoint="/auth/accept-invite" title="Activá tu cuenta"
      subtitle={i => `Hola ${i.nombre}, elegí la contraseña para ${i.email}.`} submitText="Activar cuenta"
      onDone={session => { startSession(session); navigate('/', { replace: true }); }} />
  );
}
