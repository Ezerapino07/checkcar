import { useEffect, useId, useRef, useState } from 'react';
import { I } from './icons';

const cx = (...c) => c.filter(Boolean).join(' ');

export function Button({ variant = 'secondary', size, block, loading, icon, children, className, type = 'button', disabled, ...p }) {
  return (
    <button type={type} className={cx('btn', `btn-${variant}`, size && `btn-${size}`, block && 'btn-block', !children && 'btn-icon', className)}
      disabled={disabled || loading} aria-busy={loading || undefined} {...p}>
      {loading ? <span className="spinner" /> : icon}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, required, children, className, htmlFor }) {
  return (
    <div className={cx('field', className)}>
      {label && <label className="field-label" htmlFor={htmlFor}>{label}{required && <span className="req">*</span>}</label>}
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

export function Input({ label, hint, error, required, className, suffix, ...p }) {
  const id = useId();
  const input = <input id={id} className={cx('input', error && 'invalid')} required={required} aria-invalid={!!error || undefined} {...p} />;
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className} htmlFor={id}>
      {suffix ? <div className="input-addon">{input}<span>{suffix}</span></div> : input}
    </Field>
  );
}

export function Select({ label, hint, error, required, options, className, placeholder, ...p }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className} htmlFor={id}>
      <select id={id} className="select" required={required} {...p}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map(o => {
          const value = typeof o === 'object' ? o.value : o;
          return <option key={value} value={value}>{typeof o === 'object' ? o.label : o}</option>;
        })}
      </select>
    </Field>
  );
}

export function Textarea({ label, hint, error, className, ...p }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={id}>
      <textarea id={id} className="textarea" {...p} />
    </Field>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Buscar…', className }) {
  return (
    <div className={cx('input-group', className)}>
      <span className="input-icon"><I.Search size={16} /></span>
      <input className="input" type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

// Medidor de fortaleza (orientativo; las reglas reales se validan en el servidor)
export function passwordScore(pw) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^a-zA-Z0-9]/.test(pw)) s++;
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) s = Math.min(s, 1);
  return Math.max(1, Math.min(4, s));
}
const SCORE = [null, ['Débil', 'var(--danger)'], ['Aceptable', 'var(--warning)'], ['Buena', 'var(--primary)'], ['Excelente', 'var(--success)']];

export function PasswordInput({ label = 'Contraseña', value, onChange, showStrength, autoComplete = 'current-password', error, hint, ...p }) {
  const [show, setShow] = useState(false);
  const id = useId();
  const score = showStrength ? passwordScore(value) : 0;
  return (
    <Field label={label} error={error} htmlFor={id}
      hint={showStrength ? (value ? <span style={{ color: SCORE[score][1], fontWeight: 600 }}>Seguridad: {SCORE[score][0]}</span> : hint) : hint}>
      <div className="input-group">
        <span className="input-icon"><I.Lock size={16} /></span>
        <input id={id} className={cx('input', error && 'invalid')} type={show ? 'text' : 'password'} value={value}
          onChange={e => onChange(e.target.value)} autoComplete={autoComplete} style={{ paddingRight: 40 }} {...p} />
        <span className="input-action">
          <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={() => setShow(s => !s)}
            aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{show ? <I.EyeOff size={16} /> : <I.Eye size={16} />}</button>
        </span>
      </div>
      {showStrength && value && (
        <div className="pw-meter" aria-hidden="true">
          {[1, 2, 3, 4].map(i => <i key={i} style={{ background: i <= score ? SCORE[score][1] : undefined }} />)}
        </div>
      )}
    </Field>
  );
}

export function Switch({ checked, onChange, label, description, disabled }) {
  return (
    <label className="check" style={{ alignItems: 'center', opacity: disabled ? 0.6 : 1 }}>
      <span className="switch">
        <input type="checkbox" checked={!!checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
        <span />
      </span>
      {(label || description) && (
        <span className="grow">
          {label && <span className="bold" style={{ display: 'block', fontSize: 13 }}>{label}</span>}
          {description && <span className="small muted">{description}</span>}
        </span>
      )}
    </label>
  );
}

export function Segmented({ value, onChange, options, block }) {
  return (
    <div className={cx('segmented', block && 'block')} role="radiogroup">
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>{o.icon}{o.label}</button>
      ))}
    </div>
  );
}

export function Card({ title, subtitle, actions, children, footer, className, bodyClassName = 'card-body', ...p }) {
  return (
    <section className={cx('card', className)} {...p}>
      {(title || actions) && (
        <header className="card-header">
          <div className="grow">
            {title && <h3 className="card-title">{title}</h3>}
            {subtitle && <p className="card-sub">{subtitle}</p>}
          </div>
          {actions && <div className="row wrap">{actions}</div>}
        </header>
      )}
      {bodyClassName === null ? children : <div className={bodyClassName}>{children}</div>}
      {footer && <footer className="card-footer">{footer}</footer>}
    </section>
  );
}

export const Badge = ({ tone = 'gray', dot, children, className }) => (
  <span className={cx('badge', `tone-${tone}`, dot && 'badge-dot', className)}>{children}</span>
);

export function Alert({ tone = 'info', icon, children, className }) {
  const Icon = icon || { info: I.Info, success: I.CheckCircle, warning: I.Alert, danger: I.Alert, purple: I.Sparkles }[tone];
  return <div className={cx('alert', `alert-${tone}`, className)} role={tone === 'danger' ? 'alert' : undefined}><Icon size={17} /><div className="grow">{children}</div></div>;
}

export function Stat({ label, value, sub, icon, tone = 'blue' }) {
  return (
    <div className="card stat">
      <div className={cx('stat-icon', `tone-${tone}`)}>{icon}</div>
      <div className="grow">
        <div className="stat-value truncate">{value}</div>
        <div className="stat-label">{label}</div>
        {sub && <div className="tiny faint">{sub}</div>}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}

export function Empty({ icon, title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon || <I.Search />}</div>
      {title && <div className="empty-title">{title}</div>}
      {children && <div className="small">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const Spinner = ({ large }) => <span className={cx('spinner', large && 'spinner-lg')} role="status" aria-label="Cargando" />;
// Rueda grande "quemando caucho": gira y larga humo hacia atrás desde el piso.
export const PageLoading = () => (
  <div className="page-loading">
    <span className="burnout">
      <span className="burnout-smoke" aria-hidden="true"><i /><i /><i /><i /><i /></span>
      <Spinner large />
    </span>
  </div>
);
export const Skeleton = ({ h = 16, w = '100%', style }) => <div className="skeleton" style={{ height: h, width: w, ...style }} />;

export function Modal({ open = true, title, onClose, children, footer, width = 820, closeOnBackdrop = true }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = e => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector('input,select,textarea,button:not([data-close])')?.focus(), 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (closeOnBackdrop && e.target === e.currentTarget) onClose?.(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} style={{ maxWidth: width }} ref={ref}>
        <div className="modal-header">
          <div className="modal-title">{title}</div>
          <button type="button" data-close className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Cerrar"><I.X /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs({ value, onChange, tabs }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(t => (
        <button key={t.value} role="tab" aria-selected={value === t.value} className={cx('tab', value === t.value && 'active')}
          onClick={() => onChange(t.value)}>{t.icon}{t.label}</button>
      ))}
    </div>
  );
}

// Cierra un menú al hacer click afuera
export function useClickOutside(ref, onOutside, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const h = e => { if (ref.current && !ref.current.contains(e.target)) onOutside(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onOutside, active]);
}
