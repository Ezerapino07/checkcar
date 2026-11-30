import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: getToken() ? 'loading' : 'anonymous', user: null, tenant: null, notice: null });

  const loadSession = useCallback(async () => {
    if (!getToken()) {
      setState(s => ({ ...s, status: 'anonymous', user: null, tenant: null }));
      return;
    }
    try {
      const d = await api.get('/auth/me');
      setState({ status: 'authenticated', user: d.user, tenant: d.tenant, notice: null });
    } catch (err) {
      if (err.status === 401) setState({ status: 'anonymous', user: null, tenant: null, notice: null });
      // Sin conexión: se mantiene el token y se reintenta
      else setState(s => ({ ...s, status: 'error', error: err.message }));
    }
  }, []);

  useEffect(() => { loadSession(); }, [loadSession]);

  // El cliente de API avisa cuando el servidor rechaza la sesión
  useEffect(() => {
    const onExpired = e => setState({ status: 'anonymous', user: null, tenant: null, notice: e.detail || 'Tu sesión terminó. Volvé a ingresar.' });
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  // Recibe { token, user, tenant } del login, la verificación de email o la invitación
  const startSession = useCallback(session => {
    setToken(session.token);
    setState({ status: 'authenticated', user: session.user, tenant: session.tenant, notice: null });
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setState({ status: 'anonymous', user: null, tenant: null, notice: null });
  }, []);

  const setTenant = useCallback(tenant => setState(s => ({ ...s, tenant })), []);
  const setUser = useCallback(user => setState(s => ({ ...s, user: { ...s.user, ...user } })), []);

  return (
    <AuthContext.Provider value={{ ...state, isAdmin: state.user?.rol === 'admin', startSession, logout, reload: loadSession, setTenant, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
