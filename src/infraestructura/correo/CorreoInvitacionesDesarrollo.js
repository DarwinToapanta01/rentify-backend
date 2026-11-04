import { ServicioCorreoInvitaciones } from '../../aplicacion/puertos/ServicioCorreoInvitaciones.js';
import { crearContenidoInvitacion } from './PlantillaInvitacion.js';

export class CorreoInvitacionesDesarrollo extends ServicioCorreoInvitaciones {
  constructor({ urlBase = process.env.FRONTEND_URL ?? 'http://localhost:5173' } = {}) {
    super();
    this.urlBase = urlBase;
  }

  async enviarInvitacion({ invitacion, token }) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('El adaptador de correo de desarrollo está deshabilitado en producción.');
    }
    const contenido = crearContenidoInvitacion({ invitacion, token, urlBase: this.urlBase });
    console.info(`[correo-desarrollo] Invitación para ${invitacion.correo}: ${contenido.enlace}`);
    return { messageId: `desarrollo-${invitacion.id}` };
  }
}
