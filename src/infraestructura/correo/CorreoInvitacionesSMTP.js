import nodemailer from 'nodemailer';
import { ServicioCorreoInvitaciones } from '../../aplicacion/puertos/ServicioCorreoInvitaciones.js';
import { crearContenidoInvitacion } from './PlantillaInvitacion.js';

export class CorreoInvitacionesSMTP extends ServicioCorreoInvitaciones {
  constructor(configuracion = {}) {
    super();
    this.configuracion = {
      host: configuracion.host ?? process.env.SMTP_HOST,
      port: Number(configuracion.port ?? process.env.SMTP_PORT ?? 587),
      secure: configuracion.secure ?? process.env.SMTP_SECURE === 'true',
      user: configuracion.user ?? process.env.SMTP_USER,
      pass: configuracion.pass ?? process.env.SMTP_PASSWORD,
      remitente: configuracion.remitente ?? process.env.SMTP_FROM,
      urlBase: configuracion.urlBase ?? process.env.FRONTEND_URL
    };
    this.transportador = configuracion.transportador;
  }

  obtenerTransportador() {
    const c = this.configuracion;
    if (!c.host || !c.remitente || !c.urlBase) throw new Error('La configuración SMTP está incompleta.');
    if (!this.transportador) {
      this.transportador = nodemailer.createTransport({
        host: c.host,
        port: c.port,
        secure: c.secure,
        auth: c.user ? { user: c.user, pass: c.pass } : undefined
      });
    }
    return this.transportador;
  }

  async enviarInvitacion({ invitacion, token }) {
    const contenido = crearContenidoInvitacion({ invitacion, token, urlBase: this.configuracion.urlBase });
    return this.obtenerTransportador().sendMail({
      from: this.configuracion.remitente,
      to: invitacion.correo,
      subject: contenido.asunto,
      html: contenido.html,
      disableFileAccess: true,
      disableUrlAccess: true
    });
  }
}
