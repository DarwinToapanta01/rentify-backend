import { ErrorDominio } from '../errores/ErrorDominio.js';
import { Dinero } from '../objetos-valor/Dinero.js';

export class Cuota {
  constructor({ id, contratoId, periodo, venceEn, canon, canonBase, descuento = Dinero.desdeCentavos(0), moraConfirmada = Dinero.desdeCentavos(0), estado = 'PENDIENTE', pagadaEn = null }) {
    const base = canonBase ?? canon;
    if (!id || !(base instanceof Dinero) || !(descuento instanceof Dinero) || !(moraConfirmada instanceof Dinero)) {
      throw new ErrorDominio('CUOTA_INVALIDA', 'Cuota inválida.');
    }
    if (!['PENDIENTE', 'EN_REVISION', 'VENCIDA', 'PAGADA'].includes(estado)) {
      throw new ErrorDominio('ESTADO_INVALIDO', 'Estado de cuota inválido.');
    }
    this.id = id;
    this.contratoId = contratoId;
    this.periodo = periodo;
    this.venceEn = venceEn ? new Date(venceEn) : null;
    this.canon = base;
    this.canonBase = base;
    this.descuento = descuento;
    this.moraConfirmada = moraConfirmada;
    this.estado = estado;
    this.pagadaEn = pagadaEn ? new Date(pagadaEn) : null;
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
    this.canonBase = canon;
  }
  registrarPagoPendiente() {
    this.asegurarEditable();
    this.estado = 'EN_REVISION';
  }
  aprobarPago({ pagadaEn = new Date(), mora = Dinero.desdeCentavos(0) } = {}) {
    this.asegurarEditable();
    if (this.estado !== 'EN_REVISION') throw new ErrorDominio('PAGO_NO_PRESENTADO', 'No existe pago pendiente de aprobación.');
    this.estado = 'PAGADA';
    this.pagadaEn = pagadaEn;
    this.moraConfirmada = mora;
  }
  rechazarPago() {
    this.asegurarEditable();
    if (this.estado !== 'EN_REVISION') throw new ErrorDominio('PAGO_NO_PRESENTADO', 'No existe pago pendiente de aprobación.');
    this.estado = 'PENDIENTE';
  }
  totalSinMora() {
    return this.canonBase.restarHastaCero(this.descuento);
  }
}
