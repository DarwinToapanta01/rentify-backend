import { Dinero } from '../objetos-valor/Dinero.js';
import { ErrorDominio } from '../errores/ErrorDominio.js';

// Aplicación del descuento al CUARTO mes después de tres aprobaciones
// anticipadas consecutivas. La racha se reinicia al emitir esa cuarta cuota.
export class CalculadorDescuentoPuntualidad {
  static evaluarMes({ rachaAnterior, pagoAprobado, diasAnticipacion }) {
    if (!Number.isInteger(rachaAnterior) || rachaAnterior < 0 || rachaAnterior > 2) {
      throw new ErrorDominio('RACHA_INVALIDA', 'La racha debe estar entre 0 y 2.');
    }
    if (typeof pagoAprobado !== 'boolean') throw new ErrorDominio('PAGO_INVALIDO', 'Indique aprobación.');
    if (!Number.isInteger(diasAnticipacion)) throw new ErrorDominio('DIAS_INVALIDOS', 'Anticipación inválida.');
    const nuevaRacha = pagoAprobado && diasAnticipacion >= 2 ? rachaAnterior + 1 : 0;
    return { nuevaRacha, habilitaDescuentoSiguienteCuota: nuevaRacha === 3 };
  }
  static calcularCuota({ canon, descuentoHabilitado }) {
    if (!(canon instanceof Dinero)) throw new ErrorDominio('CANON_INVALIDO', 'Canon inválido.');
    if (typeof descuentoHabilitado !== 'boolean') throw new ErrorDominio('DESCUENTO_INVALIDO', 'Indicador inválido.');
    const descuento = descuentoHabilitado ? canon.porcentaje(5) : Dinero.desdeCentavos(0);
    return { descuento, total: canon.restarHastaCero(descuento), rachaReiniciada: descuentoHabilitado };
  }

  static evaluarHistorial(periodos) {
    if (!Array.isArray(periodos)) {
      throw new ErrorDominio('HISTORIAL_INVALIDO', 'El historial de puntualidad no es válido.');
    }
    const ultimoBeneficiado = periodos.findLastIndex((periodo) => periodo.beneficiado === true);
    const posteriores = periodos.slice(ultimoBeneficiado + 1);
    if (posteriores.length < 3) return false;

    let racha = 0;
    for (const periodo of posteriores.slice(-3)) {
      if (typeof periodo.beneficiado !== 'boolean') {
        throw new ErrorDominio('HISTORIAL_INVALIDO', 'El historial de puntualidad no es válido.');
      }
      const evaluacion = this.evaluarMes({
        rachaAnterior: racha,
        pagoAprobado: periodo.pagoAprobado,
        diasAnticipacion: periodo.diasAnticipacion
      });
      racha = evaluacion.nuevaRacha;
    }
    return racha === 3;
  }
}
