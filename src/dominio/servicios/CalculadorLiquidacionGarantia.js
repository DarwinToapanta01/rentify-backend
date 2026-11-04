import { Dinero } from '../objetos-valor/Dinero.js';
import { ErrorDominio } from '../errores/ErrorDominio.js';

export class CalculadorLiquidacionGarantia {
  static calcular(garantiaRecibida, cargos = []) {
    if (!(garantiaRecibida instanceof Dinero) || !Array.isArray(cargos)) {
      throw new ErrorDominio('LIQUIDACION_INVALIDA', 'Datos de garantía inválidos.');
    }
    let totalCargos = Dinero.desdeCentavos(0);
    for (const cargo of cargos) {
      if (!(cargo.importe instanceof Dinero) || typeof cargo.aprobado !== 'boolean') {
        throw new ErrorDominio('CARGO_INVALIDO', 'Cargo inválido.');
      }
      if (cargo.aprobado) totalCargos = totalCargos.sumar(cargo.importe);
    }
    const devolucion = garantiaRecibida.restarHastaCero(totalCargos);
    const saldoPendiente = totalCargos.restarHastaCero(garantiaRecibida);
    return { totalCargos, devolucion, saldoPendiente };
  }
}
