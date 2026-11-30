import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Button, Modal } from '../components/ui';
import { I } from '../components/icons';

// Avisos (toasts) y diálogos de confirmación propios, en lugar de alert()/confirm() del navegador
const UiContext = createContext(null);

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const idRef = useRef(0);

  const dismiss = useCallback(id => setToasts(t => t.filter(x => x.id !== id)), []);
  const toast = useCallback((message, type = 'info', ms = 4500) => {
    const id = ++idRef.current;
    setToasts(t => [...t.slice(-3), { id, message, type }]);
    setTimeout(() => dismiss(id), ms);
  }, [dismiss]);
  toast.success = m => toast(m, 'success');
  toast.error = m => toast(m, 'error', 7000);
  toast.warning = m => toast(m, 'warning', 6000);

  const confirm = useCallback(opts => new Promise(resolve => {
    setDialog({
      title: '¿Confirmás?', confirmText: 'Confirmar', cancelText: 'Cancelar', danger: false,
      ...(typeof opts === 'string' ? { message: opts } : opts),
      resolve,
    });
  }), []);

  const close = result => {
    dialog?.resolve(result);
    setDialog(null);
  };

  const icons = { success: <I.CheckCircle size={18} />, error: <I.Alert size={18} />, warning: <I.Alert size={18} />, info: <I.Info size={18} /> };
  const colors = { success: 'var(--success)', error: 'var(--danger)', warning: 'var(--warning)', info: 'var(--primary)' };

  return (
    <UiContext.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`} role={t.type === 'error' ? 'alert' : 'status'}>
            <span style={{ color: colors[t.type] }}>{icons[t.type]}</span>
            <div className="grow">{t.message}</div>
            <button className="btn btn-ghost btn-sm btn-icon" onClick={() => dismiss(t.id)} aria-label="Cerrar aviso"><I.X size={14} /></button>
          </div>
        ))}
      </div>
      {dialog && (
        <Modal title={dialog.title} onClose={() => close(false)} width={440}
          footer={<>
            <Button onClick={() => close(false)}>{dialog.cancelText}</Button>
            <Button variant={dialog.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{dialog.confirmText}</Button>
          </>}>
          <p className="muted" style={{ lineHeight: 1.6 }}>{dialog.message}</p>
        </Modal>
      )}
    </UiContext.Provider>
  );
}

export const useUi = () => useContext(UiContext);
