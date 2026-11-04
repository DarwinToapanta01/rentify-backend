import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { enviarYRegistrar, expirarYRechazarSiCorresponde } from './auxiliaresInvitaciones.js';

export class ReenviarInvitacion {
  constructor({ repositorio, generadorTokens, servicioCorreo, reloj = () => new Date() }) {
    this.repositorio = repositorio;
    this.generadorTokens = generadorTokens;
    this.servicioCorreo = servicioCorreo;
    this.reloj = reloj;
  }

  async ejecutar(id, arrendadorId) {
    const ahora = this.reloj();
    const invitacion = await this.repositorio.buscarPropia(id, arrendadorId);
    if (!invitacion) throw new ErrorDominio('INVITACION_NO_ENCONTRADA', 'La invitación no existe.');
    await expirarYRechazarSiCorresponde(invitacion, this.repositorio, ahora);
    const { token, hash } = this.generadorTokens.generar();
    invitacion.renovar(hash, ahora);
    const actualizada = await this.repositorio.renovarTokenPendiente(invitacion);
    if (!actualizada) throw new ErrorDominio('INVITACION_FINALIZADA', 'La invitación ya fue finalizada.');
    return enviarYRegistrar({ invitacion: actualizada, token, repositorio: this.repositorio, servicioCorreo: this.servicioCorreo, ahora });
  }
}
