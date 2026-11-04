import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { CorreoElectronico } from '../../dominio/objetos-valor/CorreoElectronico.js';

export function validarIdentidadDestinatario(invitacion, identidad) {
  if (!identidad?.correoVerificado) {
    throw new ErrorDominio('CORREO_NO_VERIFICADO', 'El proveedor de identidad debe confirmar el correo electrónico.');
  }
  const correo = new CorreoElectronico(identidad.correo);
  if (!correo.equals(invitacion.correo)) {
    throw new ErrorDominio('DESTINATARIO_NO_AUTORIZADO', 'La invitación pertenece a otro destinatario.');
  }
  if (!identidad.usuarioId) {
    throw new ErrorDominio('DESTINATARIO_NO_AUTORIZADO', 'No se pudo identificar al destinatario.');
  }
}

export async function enviarYRegistrar({ invitacion, token, repositorio, servicioCorreo, ahora }) {
  try {
    await servicioCorreo.enviarInvitacion({ invitacion, token });
    return repositorio.registrarResultadoEnvio(invitacion.id, { exito: true }, ahora);
  } catch (error) {
    const mensaje = String(error?.message ?? 'Fallo desconocido').slice(0, 500);
    return repositorio.registrarResultadoEnvio(invitacion.id, { exito: false, error: mensaje }, ahora);
  }
}

export async function expirarYRechazarSiCorresponde(invitacion, repositorio, ahora) {
  if (invitacion.estado !== 'PENDIENTE') invitacion.exigirPendiente(ahora);
  if (invitacion.estaVencida(ahora)) {
    await repositorio.expirarPendiente(invitacion.id, ahora);
    throw new ErrorDominio('INVITACION_VENCIDA', 'La invitación ha expirado.');
  }
}
