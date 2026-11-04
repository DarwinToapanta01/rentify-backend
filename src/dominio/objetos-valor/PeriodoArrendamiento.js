import { ErrorDominio } from '../errores/ErrorDominio.js';

function fechaISO(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new ErrorDominio('FECHA_INVALIDA', 'La fecha debe usar YYYY-MM-DD.');
  }
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  if (Number.isNaN(fecha.valueOf()) || fecha.toISOString().slice(0, 10) !== valor) {
    throw new ErrorDominio('FECHA_INVALIDA', 'La fecha no existe.');
  }
  return fecha;
}

export class PeriodoArrendamiento {
  // Extremo inicial inclusivo, extremo final exclusivo: [inicio, fin).
  constructor(inicio, fin) {
    this.inicio = inicio;
    this.fin = fin;
    if (fechaISO(inicio) >= fechaISO(fin)) {
      throw new ErrorDominio('PERIODO_INVALIDO', 'La fecha final debe ser posterior al inicio.');
    }
    Object.freeze(this);
  }
  seSuperpone(otro) {
    return this.inicio < otro.fin && otro.inicio < this.fin;
  }
}
