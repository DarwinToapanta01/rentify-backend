'use client';
import { useState } from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import SignaturePad from './SignaturePad.jsx';

export default function ContractSignatureForm({ revision, enviar, ocupado }) {
  const [aceptado, setAceptado] = useState(false);
  const [modalidad, setModalidad] = useState('DIBUJADA');
  const [imagen, setImagen] = useState(null);
  const [confirmacion, setConfirmacion] = useState('');
  const completo = aceptado && (modalidad === 'DIBUJADA' ? Boolean(imagen) : confirmacion === 'ACEPTO');

  function cambiarModalidad(event) {
    setModalidad(event.target.value);
    setImagen(null);
    setConfirmacion('');
  }

  function confirmar(event) {
    event.preventDefault();
    if (!completo || ocupado) return;
    enviar({ documentoVersion: revision.documentoVersion, documentoSha256: revision.documentoSha256,
      consentimientoAceptado: aceptado, consentimiento: revision.consentimiento.texto,
      versionConsentimiento: revision.consentimiento.version, modalidad,
      ...(modalidad === 'DIBUJADA' ? { imagen } : { confirmacionAccesible: confirmacion }) });
  }

  return <form onSubmit={confirmar} className="space-y-4 min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5" aria-label="Consentimiento y firma contractual">
    <div><h4 className="font-extrabold text-slate-800">Consentimiento y firma</h4><p className="mt-1 text-sm text-slate-600">Versión {revision.documentoVersion} · {revision.rolActual === 'ARRENDADOR' ? 'Arrendador' : 'Arrendatario'}</p><p className="mt-2 text-xs text-slate-500 break-all">SHA-256 original<br/>{revision.documentoSha256}</p></div>
    <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-700"><input type="checkbox" required checked={aceptado} onChange={e => setAceptado(e.target.checked)} disabled={ocupado} className="mt-1 shrink-0 size-4 accent-emerald-700"/><span>{revision.consentimiento.texto}</span></label>
    <fieldset className="space-y-2" disabled={ocupado}>
      <legend className="label">Modalidad de consentimiento</legend>
      <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm"><input type="radio" name="modalidad" value="DIBUJADA" checked={modalidad === 'DIBUJADA'} onChange={cambiarModalidad} className="accent-emerald-700"/> Dibujar firma manuscrita</label>
      <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm"><input type="radio" name="modalidad" value="CONSENTIMIENTO_ACCESIBLE" checked={modalidad === 'CONSENTIMIENTO_ACCESIBLE'} onChange={cambiarModalidad} className="accent-emerald-700"/> Consentimiento textual accesible</label>
    </fieldset>
    {modalidad === 'DIBUJADA' ? <SignaturePad onChange={setImagen} disabled={ocupado}/> : <label className="block"><span className="label">Escriba ACEPTO para confirmar</span><input className="field" value={confirmacion} maxLength={6} onChange={e => setConfirmacion(e.target.value.toUpperCase())} disabled={ocupado} autoComplete="off"/><span className="block text-xs mt-2 text-slate-500">Se registra su confirmación textual autenticada, sin generar una imagen de firma manuscrita.</span></label>}
    <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={!completo || ocupado}>{ocupado ? <><LoaderCircle size={16} className="animate-spin"/>Registrando consentimiento…</> : <><Check size={17}/>Confirmar firma</>}</button>
  </form>;
}
