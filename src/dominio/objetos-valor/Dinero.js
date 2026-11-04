import { ErrorDominio } from '../errores/ErrorDominio.js';

// Los valores del dominio se manejan como CENTAVOS enteros para evitar
// operaciones financieras con punto flotante.
export class Dinero {
  constructor(centavos, moneda = 'USD') {
    if (!Number.isSafeInteger(centavos) || centavos < 0) {
      throw new ErrorDominio('DINERO_INVALIDO', 'Los centavos deben ser un entero no negativo.');
    }
    if (moneda !== 'USD') throw new ErrorDominio('MONEDA_NO_SOPORTADA', 'Solo se admite USD.');
    this.centavos = centavos;
    this.moneda = moneda;
    Object.freeze(this);
  }

  static desdeCentavos(centavos) { return new Dinero(centavos); }
  static desdeDolares(valor) {
    if (typeof valor !== 'string' || !/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(valor)) {
      throw new ErrorDominio('DINERO_INVALIDO', 'Use un importe decimal como cadena: "200.00".');
    }
    const [entero, decimal = ''] = valor.split('.');
    const centavos = Number(entero) * 100 + Number(decimal.padEnd(2, '0'));
    return new Dinero(centavos);
  }

  sumar(otro) { this.#validar(otro); return new Dinero(this.centavos + otro.centavos); }
  restarHastaCero(otro) { this.#validar(otro); return new Dinero(Math.max(0, this.centavos - otro.centavos)); }
  porcentaje(porcentaje) {
    if (!Number.isInteger(porcentaje) || porcentaje < 0 || porcentaje > 10000) {
      throw new ErrorDominio('PORCENTAJE_INVALIDO', 'El porcentaje debe ser entero entre 0 y 10000.');
    }
    return new Dinero(Math.round(this.centavos * porcentaje / 100));
  }
  #validar(otro) {
    if (!(otro instanceof Dinero) || otro.moneda !== this.moneda) {
      throw new ErrorDominio('DINERO_INCOMPATIBLE', 'Los importes deben compartir moneda.');
    }
  }
  aJSON() { return { importe: (this.centavos / 100).toFixed(2), moneda: this.moneda }; }
}
