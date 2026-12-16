'use client';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, CircleX, X } from 'lucide-react';
import { crearToast } from '@/lib/toast.js';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const quitar = useCallback(id => setToasts(actuales => actuales.filter(item => item.id !== id)), []);
  const mostrar = useCallback((mensaje, tipo = 'success') => {
    const id = crypto.randomUUID();
    setToasts(actuales => [...actuales.slice(-3), { id, ...crearToast(mensaje, tipo) }]);
    setTimeout(() => quitar(id), 4500);
    return id;
  }, [quitar]);
  const value = useMemo(() => ({ success: mensaje => mostrar(mensaje), error: mensaje => mostrar(mensaje, 'error') }), [mostrar]);
  return <ToastContext.Provider value={value}>{children}<div className="fixed right-4 top-4 z-[80] w-[min(24rem,calc(100vw-2rem))] space-y-2" aria-live="polite" aria-atomic="false">{toasts.map(item => <div role={item.tipo === 'error' ? 'alert' : 'status'} key={item.id} className={`toast ${item.tipo === 'error' ? 'toast-error' : 'toast-success'}`}>{item.tipo === 'error' ? <CircleX aria-hidden="true"/> : <CheckCircle2 aria-hidden="true"/>}<span className="flex-1">{item.mensaje}</span><button aria-label="Cerrar notificación" onClick={() => quitar(item.id)}><X size={17}/></button></div>)}</div></ToastContext.Provider>;
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('TOAST_PROVIDER_REQUERIDO');
  return context;
}
