'use client';
import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, LoaderCircle, PenLine, RefreshCw, X } from 'lucide-react';
import { comprobarHashDocumento, consultarFirmas, documentoSinEmitir, emitirDocumento, mensajeDocumento, mensajeFirma, obtenerDocumento, permisosDocumento, registrarFirma } from '@/lib/contract-document.js';
import { ErrorBox } from './ui.jsx';
import { useToast } from './ToastProvider.jsx';
import { useConfirmDialog } from './ConfirmDialog.jsx';
import ContractSignatureForm from './ContractSignatureForm.jsx';
import { useSincronizacion } from '@/lib/use-sincronizacion.js';

const etiquetas = { PENDIENTE_FIRMAS: 'Pendiente de firmas', FIRMA_PARCIAL: 'Una parte ha firmado', FIRMADO: 'Ambas partes firmaron', ANULADO: 'Documento anulado' };
const tareas = { generar: 'Generando contrato PDF…', descargar: 'Preparando descarga…', 'descargar-firmado': 'Preparando PDF final…', ver: 'Abriendo documento…', 'ver-firmado': 'Abriendo PDF final…', revisar: 'Verificando PDF original…', firmar: 'Registrando consentimiento…' };

export default function ContractDocument({ contrato, perfil }) {
  const permisos = permisosDocumento(contrato, perfil);
  const [estado, setEstado] = useState('consultando');
  const [seguimiento, setSeguimiento] = useState(null);
  const [accion, setAccion] = useState('');
  const [error, setError] = useState('');
  const [vista, setVista] = useState(null);
  const [revision, setRevision] = useState(null);
  const operacion = useRef(null);
  const botonVista = useRef(null);
  const toast = useToast();
  const solicitarConfirmacion = useConfirmDialog();

  async function consultar(signal, manual = false) {
    if (manual) setError('');
    try {
      const datos = await consultarFirmas(contrato.id, signal);
      if (!signal.aborted) {
        setSeguimiento(actual => JSON.stringify(actual) === JSON.stringify(datos) ? actual : datos);
        setEstado('disponible');
        if (estado === 'desconocido') setError('');
        if (!datos.puedeFirmar) setRevision(null);
      }
    } catch (e) {
      if (signal.aborted) return;
      if (![401, 403, 404].includes(e.status) && estado === 'disponible') {
        if (manual) setError(mensajeDocumento(e));
        throw e;
      }
      setSeguimiento(null);
      setRevision(null);
      setVista(null);
      if (documentoSinEmitir(e)) {
        setEstado('sin-emitir');
        if (estado === 'desconocido') setError('');
      } else {
        setEstado('desconocido');
        if (estado !== 'desconocido' || manual) setError(mensajeDocumento(e));
        throw e;
      }
    }
  }

  const sync = useSincronizacion(consultar, { clave: contrato.id, activo: permisos.consultar, intervalo: 5000 });
  useEffect(() => {
    return () => {
      operacion.current?.abort();
      operacion.current = null;
    };
  }, [contrato.id, permisos.consultar]);

  useEffect(() => {
    if (vista) return () => URL.revokeObjectURL(vista.url);
  }, [vista]);

  async function ejecutar(tipo, datosFirma) {
    if (operacion.current || !permisos.consultar) return;
    if (tipo === 'generar' && (!permisos.generar || estado !== 'sin-emitir')) return;
    if (tipo === 'firmar' && (!revision || !seguimiento?.puedeFirmar)) return;
    if (tipo === 'consultar') return sync.actualizar();
    sync.pausar();
    const controller = new AbortController();
    operacion.current = controller;
    setAccion(tipo);
    setError('');
    try {
      if (tipo === 'generar') {
        await emitirDocumento(contrato.id, controller.signal);
        if (controller.signal.aborted) return;
        toast.success('Contrato PDF generado correctamente.');
        await sync.actualizar();
      } else if (tipo === 'firmar') {
        const datos = await registrarFirma(contrato.id, datosFirma, controller.signal);
        if (controller.signal.aborted) return;
        setSeguimiento(datos);
        setRevision(null);
        setVista(null);
        toast.success(datos.firmado ? 'Ambas firmas registradas. El PDF final está disponible.' : 'Su consentimiento fue registrado correctamente.');
      } else {
        const esFinal = tipo === 'ver-firmado' || tipo === 'descargar-firmado';
        let datosRevision = null;
        if (tipo === 'revisar') {
          datosRevision = await consultarFirmas(contrato.id, controller.signal);
          if (controller.signal.aborted) return;
          setSeguimiento(datosRevision);
          if (!datosRevision.puedeFirmar) { setError(datosRevision.mensaje); return; }
        }
        const pdf = await obtenerDocumento(contrato.id, controller.signal, esFinal);
        if (datosRevision) await comprobarHashDocumento(pdf, datosRevision.documentoSha256);
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(pdf);
        if (tipo === 'ver' || tipo === 'ver-firmado' || tipo === 'revisar') {
          setVista({ url, esFinal });
          setRevision(datosRevision);
        } else {
          const enlace = document.createElement('a');
          enlace.href = url;
          enlace.download = esFinal ? 'contrato-firmado.pdf' : 'contrato.pdf';
          document.body.appendChild(enlace);
          enlace.click();
          enlace.remove();
          setTimeout(() => URL.revokeObjectURL(url), 30_000);
        }
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      const mensaje = mensajeFirma(e);
      if ([401, 403, 404].includes(e.status) && e.codigo !== 'DOCUMENTO_FIRMADO_NO_ENCONTRADO') {
        setVista(null); setRevision(null); setSeguimiento(null);
        setEstado(documentoSinEmitir(e) ? 'sin-emitir' : 'desconocido');
      } else if (['firmar', 'revisar'].includes(tipo) && e.status === 409) {
        setVista(null); setRevision(null);
        await sync.actualizar();
      }
      if (!controller.signal.aborted) {
        setError(mensaje);
        if (tipo === 'firmar' || tipo === 'revisar' || tipo === 'generar') toast.error(mensaje);
      }
    } finally {
      if (operacion.current === controller) {
        operacion.current = null;
        setAccion('');
        sync.reanudar();
      }
    }
  }

  function cerrarVista() {
    setRevision(null);
    setVista(null);
    botonVista.current?.focus();
  }

  if (!permisos.consultar) return null;
  const ocupado = Boolean(accion) || estado === 'consultando';
  return <section className="min-w-0 rounded-xl border border-slate-200 bg-white overflow-hidden" aria-label="Documento contractual" aria-busy={ocupado}>
    <header className="flex flex-wrap items-center justify-between gap-3 bg-[#172027] px-4 py-4 sm:px-5 text-white">
      <div className="flex items-center gap-3 min-w-0"><span className="grid place-items-center shrink-0 w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-300"><FileText size={21}/></span><h3 className="font-extrabold">Contrato PDF</h3></div>
      {estado === 'disponible' && seguimiento && <span className={`status ${seguimiento.estado === 'ANULADO' ? 'status-danger' : seguimiento.estado === 'FIRMADO' ? '' : 'status-warning'}`}>{etiquetas[seguimiento.estado]}</span>}
      {estado === 'sin-emitir' && <span className="status status-neutral">Sin emitir</span>}
    </header>
    <div className="space-y-4 p-4 sm:p-5">
      {ocupado && <p className="flex items-center gap-2 text-sm text-slate-500" role="status"><LoaderCircle size={17} className="animate-spin"/>{tareas[accion] ?? 'Consultando documento…'}</p>}
      {error && <ErrorBox error={error}/>}
      {estado === 'sin-emitir' && !permisos.generar && <p className="text-sm text-slate-600">El arrendador todavía no ha emitido el documento.</p>}
      {estado === 'disponible' && seguimiento && <>
        <div className="grid sm:grid-cols-2 gap-2" aria-label="Estado de firmas">{seguimiento.firmas.map(firma => <div key={firma.rol} className="rounded-lg border border-slate-200 p-3 min-w-0"><p className="text-sm font-bold text-slate-800">{firma.rol === 'ARRENDADOR' ? 'Arrendador' : 'Arrendatario'}</p><span className={`status mt-2 ${firma.estado === 'REGISTRADA' ? '' : 'status-warning'}`}>{firma.estado === 'REGISTRADA' ? 'Consentimiento registrado' : 'Pendiente'}</span>{firma.firmadoEn && <p className="text-xs text-slate-500 mt-2">{new Date(firma.firmadoEn).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' })} · {firma.modalidad === 'DIBUJADA' ? 'Firma dibujada' : 'Confirmación accesible'}</p>}</div>)}</div>
        {seguimiento.mensaje && seguimiento.motivo !== 'FIRMA_DUPLICADA' && <p className="text-sm text-slate-600">{seguimiento.mensaje}</p>}
      </>}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        {estado === 'sin-emitir' && permisos.generar && <button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => solicitarConfirmacion({ titulo: 'Emitir contrato PDF', descripcion: '¿Desea emitir el contrato PDF con los datos actuales? Una vez emitido, se conservará ese mismo documento.', etiqueta: 'Emitir PDF' }, () => ejecutar('generar'))}><FileText size={16}/>Generar contrato PDF</button>}
        {estado === 'disponible' && seguimiento && <>
          {seguimiento.puedeFirmar && <button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => ejecutar('revisar')}><PenLine size={16}/>Revisar y firmar contrato</button>}
          <button type="button" ref={botonVista} className="btn btn-secondary" aria-expanded={Boolean(vista && !vista.esFinal)} disabled={ocupado} onClick={() => ejecutar('ver')}><Eye size={16}/>Ver contrato</button>
          <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => ejecutar('descargar')}><Download size={16}/>Descargar PDF original</button>
          <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => ejecutar('consultar')}><RefreshCw size={16}/>Actualizar firmas</button>
        </>}
        {(estado === 'desconocido' || estado === 'sin-emitir' && !permisos.generar) && <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => ejecutar('consultar')}><RefreshCw size={16}/>Consultar documento</button>}
      </div>
      {estado === 'disponible' && seguimiento?.firmado && <div className="notice space-y-3"><h4 className="font-extrabold">PDF final con evidencias de consentimiento</h4><p className="text-xs break-all">SHA-256 final<br/>{seguimiento.firmado.sha256}</p><div className="flex flex-col sm:flex-row sm:flex-wrap gap-2"><button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => ejecutar('descargar-firmado')}><Download size={16}/>Descargar PDF firmado</button><button type="button" className="btn btn-secondary" disabled={ocupado} onClick={() => ejecutar('ver-firmado')}><Eye size={16}/>Ver PDF firmado</button></div></div>}
      {vista && <div className="min-w-0 rounded-xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border-b border-slate-200 p-3">
          <h4 className="font-bold text-sm text-slate-800">{vista.esFinal ? 'Vista previa del PDF firmado' : 'Vista previa del PDF original'}</h4>
          <div className="flex flex-wrap gap-2">
            <a href={vista.url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary"><ExternalLink size={15}/>Abrir PDF</a>
            <button type="button" onClick={cerrarVista} disabled={ocupado} className="btn btn-secondary"><X size={16}/>Cerrar vista previa</button>
          </div>
        </div>
        <iframe title={vista.esFinal ? 'Vista previa del contrato firmado' : 'Vista previa del contrato PDF'} src={vista.url} className="block w-full min-w-0 h-[min(60vh,38rem)] bg-slate-100 border-0"/>
      </div>}
      {revision && <ContractSignatureForm revision={revision} enviar={datos => solicitarConfirmacion({ titulo: 'Registrar consentimiento', descripcion: '¿Confirma que revisó el PDF original y desea registrar su consentimiento para esta versión?', etiqueta: 'Registrar consentimiento' }, () => ejecutar('firmar', datos))} ocupado={ocupado}/>}
    </div>
  </section>;
}
