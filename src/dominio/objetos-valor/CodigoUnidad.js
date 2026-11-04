import { ErrorDominio } from '../errores/ErrorDominio.js';
export class CodigoUnidad {
  constructor(valor) {
    const normalizado = typeof valor === 'string' ? valor.trim().toUpperCase() : '';
    if (!/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(normalizado)) {
      throw new ErrorDominio('CODIGO_UNIDAD_INVALIDO','Código de unidad inválido: use 1 a 20 caracteres alfanuméricos o guiones.');
    }
    this.valor = normalizado;
    Object.freeze(this);
  }
  toString(){return this.valor;}
}
