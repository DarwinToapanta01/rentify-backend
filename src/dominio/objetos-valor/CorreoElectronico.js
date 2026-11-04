import { ErrorDominio } from '../errores/ErrorDominio.js';

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class CorreoElectronico {
  constructor(valor) {
    const normalizado = String(valor ?? '').trim().toLowerCase();
    if (normalizado.length > 254 || !PATRON_CORREO.test(normalizado)) {
      throw new ErrorDominio('CORREO_INVALIDO', 'El correo electrónico no es válido.');
    }
    this.valor = normalizado;
    Object.freeze(this);
  }

  equals(otro) {
    return this.valor === (otro instanceof CorreoElectronico ? otro.valor : new CorreoElectronico(otro).valor);
  }

  toString() {
    return this.valor;
  }
}
