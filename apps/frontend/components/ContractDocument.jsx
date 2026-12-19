'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { documentoSinEmitir, emitirDocumento, mensajeDocumento, obtenerDocumento, permisosDocumento } from '@/lib/contract-document.js';
import { ErrorBox } from './ui.jsx';
import { useToast } from './ToastProvider.jsx';

export default function ContractDocument({ contrato, perfil }) {
  const permisos = permisosDocumento(contrato, perfil);
  const [estado, setEstado] = useState('consultando');
  const [accion, setAccion] = useState('');
  const [error, setError] = useState('');
  const [vista, setVista] = useState(null);
  const operacion = useRef(null);
  const botonVista = useRef(null);
  const toast = useToast();

  async function consultar(signal) {
    setEstado('consultando');
    setError('');
    try {
      await obtenerDocumento(contrato.id, signal);
      if (!signal.aborted) setEstado('disponible');
    } catch (e) {
      if (signal.aborted) return;
      if (documentoSinEmitir(e)) setEstado('sin-emitir');
      else {
        setEstado('desconocido');
        setError(mensajeDocumento(e));
      }
    }
  }

  useEffect(() => {
    if (!permisos.consultar) return;
    const controller = new AbortController();
    consultar(controller.signal);
    return () => {
      controller.abort();
      operacion.current?.abort();
      operacion.current = null;
    };
  }, [contrato.id, permisos.consultar]);

  useEffect(() => {
    if (vista) return () => URL.revokeObjectURL(vista);
  }, [vista]);

  async function ejecutar(tipo) {
    if (operacion.current || !permisos.consultar) return;
    if (tipo === 'generar' && (!permisos.generar || estado !== 'sin-emitir')) return;
    if (tipo === 'generar' && !window.confirm('¿Desea emitir el contrato PDF con los datos actuales? Una vez emitido, se conservará ese mismo documento.')) return;
    const controller = new AbortController();
    operacion.current = controller;
    setAccion(tipo);
    setError('');
    try {
      if (tipo === 'consultar') {
        await consultar(controller.signal);
      } else if (tipo === 'generar') {
        await emitirDocumento(contrato.id, controller.signal);
        if (controller.signal.aborted) return;
        setEstado('disponible');
        toast.success('Contrato PDF generado correctamente.');
      } else {
        const pdf = await obtenerDocumento(contrato.id, controller.signal);
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(pdf);
        if (tipo === 'ver') setVista(url);
        else {
          const enlace = document.createElement('a');
          enlace.href = url;
          enlace.download = 'contrato.pdf';
          document.body.appendChild(enlace);
          enlace.click();
          enlace.remove();
          setTimeout(() => URL.revokeObjectURL(url), 30_000);
        }
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(mensajeDocumento(e));
      if ([401, 403, 404].includes(e.status)) {
        setVista(null);
        setEstado(documentoSinEmitir(e) ? 'sin-emitir' : 'desconocido');
      }
    } finally {
      if (operacion.current === controller) {
        operacion.current = null;
        setAccion('');
      }
    }
  }

  function cerrarVista() {
    setVista(null);
    botonVista.current?.focus();
  }

  if (!permisos.consultar) return null;
  const ocupado = Boolean(accion) || estado === 'consultando';
  return <section className="min-w-0 rounded-xl border border-slate-200 bg-white overflow-hidden" aria-label="Documento contractual" aria-busy={ocupado}>
    <header className="flex flex-wrap items-center justify-between gap-3 bg-[#172027] px-4 py-4 sm:px-5 text-white">
      <div className="flex items-center gap-3 min-w-0"><span className="grid place-items-center shrink-0 w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-300"><FileText size={21}/></span><h3 className="font-extrabold">Contrato PDF</h3></div>
      {estado === 'disponible' && <span className="status status-warning">Pendiente de firmas</span>}
      {estado === 'sin-emitir' && <span className="status status-neutral">Sin emitir</span>}
    </header>
    <div className="space-y-4 p-4 sm:p-5">
      {ocupado && <p className="flex items-center gap-2 text-sm text-slate-500" role="status"><LoaderCircle size={17} className="animate-spin"/>{accion === 'generar' ? 'Generando contrato PDF…' : accion === 'descargar' ? 'Preparando descarga…' : accion === 'ver' ? 'Abriendo documento…' : 'Consultando documento…'}</p>}
      {error && <ErrorBox error={error}/>}
      {estado === 'sin-emitir' && !permisos.generar && <p className="text-sm text-slate-600">El arrendador todavía no ha emitido el documento.</p>}
      {estado === 'disponible' && <p className="text-sm text-slate-600">El documento está disponible para ambas partes.</p>}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        {estado === 'sin-emitir' && permisos.generar && <button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => ejecutar('generar')}><FileText size={16}/>Generar contrato PDF</button>}
        {estado === 'disponible' && <>
          <button type="button" ref={botonVista} aria-expanded={Boolean(vista)} className="btn btn-primary" disabled={ocupado} onClick={() => ejecutar('ver')}><Eye size={16}/>Ver contrato</button>
          <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => ejecutar('descargar')}><Download size={16}/>Descargar PDF</button>
        </>}
        {(estado === 'desconocido' || estado === 'sin-emitir' && !permisos.generar) && <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => ejecutar('consultar')}><RefreshCw size={16}/>Consultar documento</button>}
      </div>
      {vista && <div className="min-w-0 rounded-xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border-b border-slate-200 p-3">
          <h4 className="font-bold text-sm text-slate-800">Vista previa</h4>
          <div className="flex flex-wrap gap-2">
            <a href={vista} target="_blank" rel="noopener noreferrer" className="btn btn-secondary"><ExternalLink size={15}/>Abrir PDF</a>
            <button type="button" onClick={cerrarVista} className="btn btn-secondary"><X size={16}/>Cerrar vista previa</button>
          </div>
        </div>
        <iframe title="Vista previa del contrato PDF" src={vista} className="block w-full min-w-0 h-[min(60vh,38rem)] bg-slate-100 border-0"/>
      </div>}
    </div>
  </section>;
}
