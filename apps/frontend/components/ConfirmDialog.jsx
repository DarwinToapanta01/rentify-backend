'use client';
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CircleHelp, LoaderCircle } from 'lucide-react';
import { mensajeError } from '@/lib/api-client.js';
import { useToast } from './ToastProvider.jsx';

const ConfirmContext = createContext(null);

export function ConfirmDialog({ titulo, descripcion, etiqueta = 'Confirmar', peligro = false, cargando, cancelar, ejecutar, origen }) {
  const dialogo = useRef(null);
  const botonCancelar = useRef(null);
  const botonConfirmar = useRef(null);
  const estadoCarga = useRef(null);
  const contenedorOrigen = useRef(origen?.closest?.('[role="dialog"]'));
  const tituloId = useId();
  const descripcionId = useId();
  const Icono = peligro ? AlertTriangle : CircleHelp;

  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    botonCancelar.current.focus();
    return () => {
      if (elemento.open) elemento.close();
      if (origen?.isConnected && !origen.disabled) origen.focus();
      else if (contenedorOrigen.current?.isConnected) contenedorOrigen.current.querySelector('button:not(:disabled)')?.focus();
      else document.querySelector('button[aria-current="page"]')?.focus();
    };
  }, [origen]);

  useEffect(() => {
    if (cargando) estadoCarga.current?.focus();
  }, [cargando]);

  function teclado(event) {
    if (event.key !== 'Tab') return;
    if (cargando) {
      event.preventDefault();
      estadoCarga.current?.focus();
    } else if (event.shiftKey && document.activeElement === botonCancelar.current) {
      event.preventDefault();
      botonConfirmar.current.focus();
    } else if (!event.shiftKey && document.activeElement === botonConfirmar.current) {
      event.preventDefault();
      botonCancelar.current.focus();
    }
  }

  return <dialog ref={dialogo} role="alertdialog" aria-modal="true" aria-labelledby={tituloId} aria-describedby={descripcionId} aria-busy={cargando} className="panel confirm-dialog shadow-2xl p-5 sm:p-6" onCancel={event => { event.preventDefault(); cancelar(); }} onKeyDown={teclado}>
    <div className="flex items-start gap-4">
      <span className={`shrink-0 grid place-items-center w-11 h-11 rounded-xl ${peligro ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}><Icono size={23} aria-hidden="true"/></span>
      <div className="min-w-0 flex-1">
        <h2 id={tituloId} className="font-extrabold text-lg text-slate-900">{titulo}</h2>
        <p id={descripcionId} className="mt-2 text-sm leading-relaxed text-slate-600">{descripcion}</p>
      </div>
    </div>
    {cargando && <p ref={estadoCarga} tabIndex={-1} role="status" className="mt-4 flex items-center gap-2 text-sm text-slate-600"><LoaderCircle size={17} className="animate-spin" aria-hidden="true"/> Procesando solicitud…</p>}
    <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:justify-end gap-2">
      <button ref={botonCancelar} type="button" className="btn btn-secondary" disabled={cargando} onClick={cancelar}>Cancelar</button>
      <button ref={botonConfirmar} type="button" className={`btn ${peligro ? 'btn-confirm-danger' : 'btn-primary'}`} disabled={cargando} onClick={ejecutar}>{etiqueta}</button>
    </div>
  </dialog>;
}

export function ConfirmDialogProvider({ children }) {
  const [solicitud, setSolicitud] = useState(null);
  const [cargando, setCargando] = useState(false);
  const pendiente = useRef(null);
  const toast = useToast();

  function solicitar(opciones, accion) {
    if (pendiente.current) return;
    const nueva = { ...opciones, accion, origen: document.activeElement, ejecutando: false };
    pendiente.current = nueva;
    setSolicitud(nueva);
  }

  function cancelar() {
    if (pendiente.current?.ejecutando) return;
    pendiente.current = null;
    setSolicitud(null);
  }

  async function ejecutar() {
    const actual = pendiente.current;
    if (!actual || actual.ejecutando) return;
    actual.ejecutando = true;
    setCargando(true);
    try {
      await actual.accion();
    } catch (error) {
      toast.error(mensajeError(error));
    } finally {
      pendiente.current = null;
      setCargando(false);
      setSolicitud(null);
    }
  }

  return <ConfirmContext.Provider value={solicitar}>{children}{solicitud && <ConfirmDialog {...solicitud} cargando={cargando} cancelar={cancelar} ejecutar={ejecutar}/>}</ConfirmContext.Provider>;
}

export function useConfirmDialog() {
  const contexto = useContext(ConfirmContext);
  if (!contexto) throw new Error('CONFIRM_DIALOG_PROVIDER_REQUERIDO');
  return contexto;
}
