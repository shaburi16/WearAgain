import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (toast) => {
      const id = ++idRef.current;
      const item = typeof toast === 'string' ? { type: 'info', message: toast } : { type: 'info', ...toast };
      setToasts((list) => [...list.slice(-3), { ...item, id }]);
      const timeout = item.duration ?? (item.type === 'error' ? 6500 : 4500);
      if (timeout > 0) setTimeout(() => dismiss(id), timeout);
      return id;
    },
    [dismiss],
  );

  const value = useMemo(
    () => ({
      push,
      success: (message, title) => push({ type: 'success', message, title }),
      error: (message, title) => push({ type: 'error', message, title }),
      info: (message, title) => push({ type: 'info', message, title }),
      dismiss,
    }),
    [push, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className={`toast toast--${t.type}`}
              role={t.type === 'error' ? 'alert' : 'status'}
            >
              <span className="toast__icon" aria-hidden="true">
                {t.type === 'success' ? <CheckCircle2 size={18} /> : t.type === 'error' ? <TriangleAlert size={18} /> : <Info size={18} />}
              </span>
              <div className="toast__body">
                {t.title ? <strong>{t.title}</strong> : null}
                <span>{t.message}</span>
              </div>
              <button type="button" className="toast__close" onClick={() => dismiss(t.id)} aria-label="Dismiss notification">
                <X size={15} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
