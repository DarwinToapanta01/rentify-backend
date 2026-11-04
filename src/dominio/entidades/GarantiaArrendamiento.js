import { ErrorDominio } from '../errores/ErrorDominio.js';
import { Dinero } from '../objetos-valor/Dinero.js';

export class GarantiaArrendamiento {
  constructor(datos) {
    if (!datos.contratoId || !(datos.importeRecibido instanceof Dinero)) throw new ErrorDominio('GARANTIA_INVALIDA', 'Datos de garantía inválidos.');
    if (!['EFECTIVO', 'TRANSFERENCIA'].includes(datos.medio)) throw new ErrorDominio('MEDIO_PAGO_INVALIDO', 'Medio de garantía inválido.');
    this.id = datos.id;
    this.contratoId = datos.contratoId;
    this.importeRecibido = datos.importeRecibido;
    this.medio = datos.medio;
    this.referencia = datos.referencia ?? null;
    this.confirmadoEn = datos.confirmadoEn ? new Date(datos.confirmadoEn) : null;
  }

  confirmar(montoExigido, ahora = new Date()) {
    if (this.confirmadoEn) throw new ErrorDominio('GARANTIA_YA_CONFIRMADA', 'La garantía ya fue confirmada.');
    if (!(montoExigido instanceof Dinero) || this.importeRecibido.centavos < montoExigido.centavos) {
      throw new ErrorDominio('GARANTIA_INSUFICIENTE', 'La garantía recibida es inferior al monto exigido.');
    }
    this.confirmadoEn = ahora;
  }
}
