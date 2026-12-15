import { ErrorDominio } from '../errores/ErrorDominio.js';
import { CodigoUnidad } from '../objetos-valor/CodigoUnidad.js';
const TIPOS = new Set(['HABITACION', 'DEPARTAMENTO', 'OFICINA', 'LOCAL', 'CASA_COMPLETA']);

export class UnidadArrendable {
  constructor({ id, propiedadId, codigo, tipo, piso = null, descripcion = null, canonBase, habilitada = true }) {
    if (!propiedadId) throw new ErrorDominio('PROPIEDAD_REQUERIDA', 'La unidad necesita una propiedad.');
    if (!TIPOS.has(tipo)) throw new ErrorDominio('TIPO_UNIDAD_INVALIDO', 'Tipo de unidad inválido.');
    const importe = Number(canonBase);
    if (!Number.isFinite(importe) || importe <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(String(canonBase))) {
      throw new ErrorDominio('CANON_INVALIDO', 'El canon debe ser positivo y tener máximo dos decimales.');
    }
    Object.assign(this, { id, propiedadId, codigo: new CodigoUnidad(codigo).valor, tipo,
      piso: piso?.trim() || null, descripcion: descripcion?.trim() || null,
      canonBase: importe.toFixed(2), habilitada });
  }
}
