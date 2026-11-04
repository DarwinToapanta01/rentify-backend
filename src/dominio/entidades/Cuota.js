import { ErrorDominio } from '../errores/ErrorDominio.js';
import { Dinero } from '../objetos-valor/Dinero.js';

export class Cuota {
  constructor({ id, canon, estado = 'PENDIENTE' }) {
    if (!id || !(canon instanceof Dinero)) throw new ErrorDominio('CUOTA_INVALIDA', 'Cuota inválida.');
    if (!['PENDIENTE', 'EN_REVISION', 'VENCIDA', 'PAGADA'].includes(estado)) {
      throw new ErrorDominio('ESTADO_INVALIDO', 'Estado de cuota inválido.');
    }
    this.id = id;
    this.canon = canon;
    this.estado = estado;
  }
  asegurarEditable() {
    if (this.estado === 'PAGADA') {
      throw new ErrorDominio('CUOTA_PAGADA_INMUTABLE', 'Una cuota pagada no puede modificarse ni eliminarse.');
    }
  }
  cambiarCanon(canon) {
    this.asegurarEditable();
    if (!(canon instanceof Dinero)) throw new ErrorDominio('CANON_INVALIDO', 'Canon inválido.');
    this.canon = canon;
  }
  registrarPagoPendiente() {
    this.asegurarEditable();
    this.estado = 'EN_REVISION';
  }
  aprobarPago() {
    this.asegurarEditable();
    if (this.estado !== 'EN_REVISION') throw new ErrorDominio('PAGO_NO_PRESENTADO', 'No existe pago pendiente de aprobación.');
    this.estado = 'PAGADA';
  }
  rechazarPago() {
    this.asegurarEditable();
    if (this.estado !== 'EN_REVISION') throw new ErrorDominio('PAGO_NO_PRESENTADO', 'No existe pago pendiente de aprobación.');
    this.estado = 'PENDIENTE';
  }
}
