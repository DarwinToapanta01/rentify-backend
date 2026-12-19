import { ErrorApi, api } from './api-client.js';
import { tieneCapacidad } from './roles.js';

export function permisosDocumento(contrato, perfil) {
  const participante = Boolean(perfil?.id && (contrato?.arrendadorId === perfil.id || contrato?.inquilinoId === perfil.id));
  const consultar = participante && (tieneCapacidad(perfil, 'ARRENDADOR') || tieneCapacidad(perfil, 'ARRENDATARIO'));
  return {
    consultar,
    generar: consultar && contrato.arrendadorId === perfil.id && tieneCapacidad(perfil, 'ARRENDADOR')
  };
}

const ruta = id => `contratos/${encodeURIComponent(id)}/documento`;

export function emitirDocumento(id, signal) {
  return api(ruta(id), { method: 'POST', signal });
}

export async function obtenerDocumento(id, signal, firmado = false) {
  const respuesta = await fetch(`/api/gateway/${ruta(id)}${firmado ? '/firmado' : ''}`, {
    headers: { accept: 'application/pdf, application/json' }, cache: 'no-store', signal
  });
  if (!respuesta.ok) throw new ErrorApi(respuesta.status, await respuesta.json().catch(() => null));
  if (!/^application\/pdf(?:\s*;|$)/i.test(respuesta.headers.get('content-type') ?? '')) {
    throw new ErrorApi(502, { codigo: 'PDF_INVALIDO', mensaje: 'El servidor no devolvió un PDF válido.' });
  }
  const pdf = await respuesta.blob();
  if (await pdf.slice(0, 5).text() !== '%PDF-') {
    throw new ErrorApi(502, { codigo: 'PDF_INVALIDO', mensaje: 'El documento recibido no es un PDF válido.' });
  }
  return pdf;
}

export const consultarFirmas = (id, signal) => api(`${ruta(id)}/firmas`, { signal });
export const registrarFirma = (id, datos, signal) => api(`${ruta(id)}/firma`, { method: 'POST', body: datos, signal });

export async function comprobarHashDocumento(pdf, esperado) {
  if (!globalThis.crypto?.subtle) throw new ErrorApi(400, { codigo: 'CONEXION_SEGURA_REQUERIDA', mensaje: 'Utilice una conexión segura para verificar y firmar el documento.' });
  const bytes = await crypto.subtle.digest('SHA-256', await pdf.arrayBuffer());
  const hash = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== esperado) throw new ErrorApi(409, { codigo: 'VERSION_DOCUMENTO_INCORRECTA', mensaje: 'El documento recibido no coincide con la versión que va a firmar.' });
}

export function mensajeFirma(error) {
  const conocidos = ['FIRMA_DUPLICADA','VERSION_DOCUMENTO_INCORRECTA','DOCUMENTO_ANULADO','DOCUMENTO_DESACTUALIZADO','DOCUMENTO_VERSION_NO_VERIFICABLE','CONSENTIMIENTO_INVALIDO','FIRMA_DIBUJADA_INVALIDA','DOCUMENTO_FIRMADO_NO_ENCONTRADO','CONEXION_SEGURA_REQUERIDA','FIRMAS_INCOMPLETAS'];
  if (conocidos.includes(error?.codigo)) return error.message;
  if (error?.status === 400) return 'Revise el consentimiento y la firma antes de continuar.';
  return mensajeDocumento(error);
}

export function documentoSinEmitir(error) {
  return error?.status === 404 && error.codigo === 'DOCUMENTO_NO_ENCONTRADO';
}

export function mensajeDocumento(error) {
  if (error?.codigo === 'DATOS_CONTRACTUALES_INCOMPLETOS' || error?.status === 422) {
    return 'Faltan datos contractuales. Ambas partes deben completar su perfil contractual y el arrendador debe revisar la dirección y descripción del inmueble y la unidad.';
  }
  if (error?.status === 401) return 'Su sesión ha expirado. Inicie sesión nuevamente.';
  if (error?.status === 403) return 'No tiene autorización para realizar esta acción.';
  if (documentoSinEmitir(error)) return 'El contrato PDF todavía no ha sido emitido.';
  if (error?.status === 404) return 'El contrato o documento solicitado no está disponible para su cuenta.';
  if (error?.status === 503) return 'El servicio de documentos no está disponible en este momento. Vuelva a intentarlo más tarde.';
  return error?.codigo === 'PDF_INVALIDO' ? error.message : 'No se pudo completar la operación con el documento. Vuelva a intentarlo.';
}
