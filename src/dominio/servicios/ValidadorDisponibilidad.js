import { ErrorDominio } from '../errores/ErrorDominio.js';
import { PeriodoArrendamiento } from '../objetos-valor/PeriodoArrendamiento.js';

export class ValidadorDisponibilidad {
  static validar(nuevoPeriodo, periodosOcupados) {
    if (!(nuevoPeriodo instanceof PeriodoArrendamiento) || !Array.isArray(periodosOcupados)) {
      throw new ErrorDominio('DISPONIBILIDAD_INVALIDA', 'Datos para disponibilidad inválidos.');
    }
    if (periodosOcupados.some((periodo) => nuevoPeriodo.seSuperpone(periodo))) {
      throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'La unidad ya está ocupada en el período solicitado.');
    }
    return true;
  }
}
