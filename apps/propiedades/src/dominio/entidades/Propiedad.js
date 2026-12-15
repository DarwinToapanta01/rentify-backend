import { ErrorDominio } from '../errores/ErrorDominio.js';
const TIPOS = new Set(['EDIFICIO', 'CASA', 'COMPLEJO_COMERCIAL', 'OTRO']);

export class Propiedad {
  constructor({ id, propietarioId, nombre, tipo, direccion, descripcion = null }) {
    if (!propietarioId) throw new ErrorDominio('PROPIETARIO_REQUERIDO', 'Se requiere un propietario.');
    if (!nombre?.trim() || nombre.trim().length > 120) throw new ErrorDominio('NOMBRE_INVALIDO', 'Nombre de propiedad inválido.');
    if (!TIPOS.has(tipo)) throw new ErrorDominio('TIPO_PROPIEDAD_INVALIDO', 'Tipo de propiedad inválido.');
    if (!direccion?.trim() || direccion.trim().length > 250) throw new ErrorDominio('DIRECCION_INVALIDA', 'Dirección inválida.');
    Object.assign(this, { id, propietarioId, nombre: nombre.trim(), tipo, direccion: direccion.trim(),
      descripcion: descripcion?.trim() || null });
  }
}
