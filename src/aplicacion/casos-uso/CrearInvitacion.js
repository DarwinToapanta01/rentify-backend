import { InvitacionArrendamiento } from '../../dominio/entidades/InvitacionArrendamiento.js';
import { enviarYRegistrar } from './auxiliaresInvitaciones.js';

export class CrearInvitacion {
  constructor({ repositorio, generadorTokens, servicioCorreo, integracionOutbox = null, reloj = () => new Date() }) {
    this.repositorio = repositorio;
    this.generadorTokens = generadorTokens;
    this.servicioCorreo = servicioCorreo;
    this.integracionOutbox = integracionOutbox;
    this.reloj = reloj;
  }

  async ejecutar(datos, arrendadorId) {
    const ahora = this.reloj();
    const { token, hash } = this.generadorTokens.generar();
    const invitacion = InvitacionArrendamiento.crear({ ...datos, arrendadorId, hashToken: hash }, ahora);
    const persistida = await this.repositorio.crearReservando(invitacion, ahora, {
      despuesDeCrear: this.integracionOutbox
        ? (creada, cliente) => this.integracionOutbox.registrarSolicitudCorreo({
          invitacion: creada,
          token,
          ahora,
          cliente
        })
        : undefined
    });
    return enviarYRegistrar({ invitacion: persistida, token, repositorio: this.repositorio, servicioCorreo: this.servicioCorreo, ahora });
  }
}
