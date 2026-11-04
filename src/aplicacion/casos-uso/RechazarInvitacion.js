import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { expirarYRechazarSiCorresponde, validarIdentidadDestinatario } from './auxiliaresInvitaciones.js';

export class RechazarInvitacion {
  constructor({ repositorio, generadorTokens, reloj = () => new Date() }) {
    this.repositorio = repositorio;
    this.generadorTokens = generadorTokens;
    this.reloj = reloj;
  }

  async ejecutar(token, identidad) {
    const ahora = this.reloj();
    const invitacion = await this.repositorio.buscarPorHashToken(this.generadorTokens.hashear(token));
    if (!invitacion) throw new ErrorDominio('INVITACION_NO_ENCONTRADA', 'La invitación no existe.');
    await expirarYRechazarSiCorresponde(invitacion, this.repositorio, ahora);
    validarIdentidadDestinatario(invitacion, identidad);
    invitacion.rechazar(identidad.usuarioId, ahora);
    const actualizada = await this.repositorio.finalizarPendiente(invitacion);
    if (!actualizada) throw new ErrorDominio('INVITACION_FINALIZADA', 'La invitación ya fue utilizada.');
    return actualizada;
  }
}
