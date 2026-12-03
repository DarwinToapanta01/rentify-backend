import nodemailer from 'nodemailer';
import { TransporteCorreo } from '../../aplicacion/puertos/TransporteCorreo.js';
import { ErrorPermanenteEvento, ErrorTransitorioEvento } from '../../dominio/errores/ErroresProcesamiento.js';

const CODIGOS_PERMANENTES = new Set(['EENVELOPE', 'EMESSAGE']);

export class TransporteSMTP extends TransporteCorreo {
  constructor({ configuracion, transport }) {
    super();
    this.transport = transport ?? nodemailer.createTransport({
      host: configuracion.host,
      port: configuracion.port,
      secure: configuracion.secure,
      auth: configuracion.user ? { user: configuracion.user, pass: configuracion.password } : undefined,
      connectionTimeout: configuracion.connectionTimeoutMs,
      greetingTimeout: configuracion.greetingTimeoutMs,
      socketTimeout: configuracion.socketTimeoutMs,
      disableFileAccess: true,
      disableUrlAccess: true
    });
  }

  async enviar(mensaje) {
    try {
      const resultado = await this.transport.sendMail(mensaje);
      if (resultado.rejected?.length) {
        const rechazo = new Error('SMTP_RECHAZO_DESTINATARIO');
        rechazo.responseCode = 550;
        throw rechazo;
      }
      const providerMessageId = String(resultado.messageId ?? '').slice(0, 128);
      if (!providerMessageId.trim()) throw new Error('RESPUESTA_SMTP_INVALIDA');
      return { providerMessageId };
    } catch (error) {
      const permanente = Number(error?.responseCode) >= 500 || CODIGOS_PERMANENTES.has(error?.code);
      const Clase = permanente ? ErrorPermanenteEvento : ErrorTransitorioEvento;
      const codigo = permanente ? 'SMTP_RECHAZO_PERMANENTE' : 'SMTP_NO_DISPONIBLE';
      throw new Clase(codigo, { cause: error, codigo });
    }
  }
}
