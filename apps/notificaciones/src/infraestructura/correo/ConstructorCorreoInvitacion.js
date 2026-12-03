import { ConstructorMensajeCorreo } from '../../aplicacion/puertos/ConstructorMensajeCorreo.js';
import { ErrorPermanenteEvento } from '../../dominio/errores/ErroresProcesamiento.js';

const CRLF = /[\r\n]/;

function escaparHtml(valor) {
  return valor.replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[caracter]);
}

function origenSeguro(valor, permitidos) {
  let url;
  try { url = new URL(valor); } catch { throw new Error('URL_INVALIDA'); }
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('URL_INVALIDA');
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('URL_INSEGURA');
  if (!permitidos.has(url.origin)) throw new Error('ORIGEN_NO_PERMITIDO');
  return url.origin;
}

export class ConstructorCorreoInvitacion extends ConstructorMensajeCorreo {
  constructor({ frontendUrl, origenesPermitidos, remitente }) {
    super();
    if (CRLF.test(remitente ?? '')) throw new Error('CONFIGURACION_REMITENTE_INVALIDA');
    this.remitente = remitente;
    this.origen = origenSeguro(frontendUrl, new Set(origenesPermitidos));
  }

  construir({ evento, token, ahora }) {
    if (evento.data.template.version !== 1 || evento.data.template.locale !== 'es-EC') {
      throw new ErrorPermanenteEvento('PLANTILLA_NO_COMPATIBLE', { codigo: 'PLANTILLA_NO_COMPATIBLE' });
    }
    if (Date.parse(evento.data.expiresAt) <= ahora.getTime()) {
      throw new ErrorPermanenteEvento('INVITACION_EXPIRADA', { codigo: 'INVITACION_EXPIRADA' });
    }
    if (CRLF.test(evento.data.recipient.email) || CRLF.test(token)) {
      throw new ErrorPermanenteEvento('DATOS_CORREO_INVALIDOS', { codigo: 'DATOS_CORREO_INVALIDOS' });
    }
    const enlace = new URL('/invitaciones', this.origen);
    enlace.searchParams.set('token', token);
    const url = enlace.toString();
    const subject = 'Invitación para gestionar una propiedad en Rentify';
    const text = `Has recibido una invitación de Rentify.\n\nAbrir invitación: ${url}\n\nEste enlace vence el ${evento.data.expiresAt}.`;
    const html = `<!doctype html><html lang="es"><body><h1>Invitación de Rentify</h1><p>Has recibido una invitación para gestionar una propiedad.</p><p><a href="${escaparHtml(url)}">Abrir invitación</a></p><p>Este enlace vence el ${escaparHtml(evento.data.expiresAt)}.</p></body></html>`;
    return {
      from: this.remitente,
      to: evento.data.recipient.email,
      subject,
      text,
      html,
      messageId: `<${evento.eventId}@notifications.rentify.local>`,
      headers: { 'X-Rentify-Event-Id': evento.eventId },
      disableFileAccess: true,
      disableUrlAccess: true
    };
  }
}
