import { ErrorDominio } from '../errores/ErrorDominio.js';

export class CodigoUnidad {
  constructor(valor) {
    const normalizado = typeof valor === 'string' ? valor.trim().toUpperCase() : '';
    if (!/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(normalizado)) {
      throw new ErrorDominio('CODIGO_UNIDAD_INVALIDO', 'Use entre 1 y 20 caracteres alfanuméricos o guiones.');
    }
    this.valor = normalizado;
    Object.freeze(this);
  }
}
