import { Dinero } from '../objetos-valor/Dinero.js';
import { ErrorDominio } from '../errores/ErrorDominio.js';

export class CalculadorMora {
  // 1 % simple por día, calculado sobre el canon y no sobre mora acumulada.
  static calcular(canon, diasAtraso, porcentajeDiario = 1) {
    if (!(canon instanceof Dinero)) throw new ErrorDominio('CANON_INVALIDO', 'Canon inválido.');
    if (!Number.isInteger(diasAtraso) || diasAtraso < 0 || diasAtraso > 36500) {
      throw new ErrorDominio('DIAS_INVALIDOS', 'Días de atraso inválidos.');
    }
    if (!Number.isInteger(porcentajeDiario) || porcentajeDiario < 0 || porcentajeDiario > 100) {
      throw new ErrorDominio('PORCENTAJE_INVALIDO', 'Porcentaje diario inválido.');
    }
    return Dinero.desdeCentavos(Math.round(canon.centavos * porcentajeDiario * diasAtraso / 100));
  }
}
