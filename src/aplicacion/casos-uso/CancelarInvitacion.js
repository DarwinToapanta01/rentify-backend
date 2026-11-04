import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { expirarYRechazarSiCorresponde } from './auxiliaresInvitaciones.js';

export class CancelarInvitacion {
  constructor({ repositorio, reloj = () => new Date() }) {
    this.repositorio = repositorio;
    this.reloj = reloj;
  }

  async ejecutar(id, arrendadorId) {
    const ahora = this.reloj();
    const invitacion = await this.repositorio.buscarPropia(id, arrendadorId);
    if (!invitacion) throw new ErrorDominio('INVITACION_NO_ENCONTRADA', 'La invitación no existe.');
    await expirarYRechazarSiCorresponde(invitacion, this.repositorio, ahora);
    invitacion.cancelar(ahora);
    const actualizada = await this.repositorio.finalizarPendiente(invitacion);
    if (!actualizada) throw new ErrorDominio('INVITACION_FINALIZADA', 'La invitación ya fue finalizada.');
    return actualizada;
  }
}
