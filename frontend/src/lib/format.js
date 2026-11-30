const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const numberFmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

export const fmtMoney = n => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)) ? '—' : ars.format(Number(n)));
export const fmtNum = n => (n === null || n === undefined || n === '' ? '—' : numberFmt.format(Number(n)));
export const fmtPct = (n, d = 2) => (Number.isFinite(n) ? `${n.toFixed(d).replace('.', ',')}%` : '—');
export const fmtKm = n => (n === null || n === undefined || n === '' ? null : `${numberFmt.format(Number(n))} km`);

export function fmtDate(d) {
  if (!d) return '—';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return day ? `${day}/${m}/${y}` : '—';
}
export const fmtDateTime = d => (d ? new Date(d).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function fmtMonth(ym) {
  if (!ym) return '';
  const [y, m] = ym.split('-');
  const name = MONTHS[Number(m) - 1] || m;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

// Fecha local (no UTC) en formato AAAA-MM-DD
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysBetween(a, b) {
  if (!a || !b) return null;
  return Math.round((new Date(String(b).slice(0, 10)) - new Date(String(a).slice(0, 10))) / 864e5);
}

// Convierte texto con formato argentino ("1.234.567,89") o de input numérico ("1234567.89") a número
export function parseNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined) return 0;
  let str = String(v).trim().replace(/\s|\$/g, '');
  if (!str) return 0;
  if (str.includes(',')) str = str.replace(/\./g, '').replace(',', '.');
  const n = Number(str);
  return Number.isFinite(n) ? n : 0;
}

export const initials = name => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');

export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
