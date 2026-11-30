import { createContext, useContext, useEffect, useState, useCallback } from 'react';

const ThemeContext = createContext(null);
const KEY = 'checkcar_theme';

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function ThemeProvider({ children }) {
  const [pref, setPref] = useState(() => {
    try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; }
  });
  const [resolved, setResolved] = useState(() => (pref === 'dark' || (pref === 'system' && systemDark()) ? 'dark' : 'light'));

  useEffect(() => {
    const apply = () => {
      const r = pref === 'dark' || (pref === 'system' && systemDark()) ? 'dark' : 'light';
      setResolved(r);
      document.documentElement.setAttribute('data-theme', r);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r === 'dark' ? '#0b1120' : '#f5f7fa');
    };
    apply();
    try { localStorage.setItem(KEY, pref); } catch { /* sin almacenamiento */ }
    if (pref !== 'system') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [pref]);

  const toggle = useCallback(() => setPref(resolved === 'dark' ? 'light' : 'dark'), [resolved]);

  return <ThemeContext.Provider value={{ pref, setPref, resolved, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
