import { Propiedad } from '../../dominio/entidades/Propiedad.js';
import { UnidadArrendable } from '../../dominio/entidades/UnidadArrendable.js';
import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export class GestionarPropiedades {
  constructor(repositorio) { this.repositorio = repositorio; }
  crear(datos, propietarioId) { return this.repositorio.crear(new Propiedad({ ...datos, propietarioId })); }
  listar(propietarioId) { return this.repositorio.listarPorPropietario(propietarioId); }
  async obtener(id, propietarioId) {
    const propiedad = await this.repositorio.buscarPropia(id, propietarioId);
    if (!propiedad) throw new ErrorDominio('PROPIEDAD_NO_ENCONTRADA', 'Propiedad no encontrada.');
    return propiedad;
  }
  async editar(id, propietarioId, cambios) {
    const anterior = await this.obtener(id, propietarioId);
    const validada = new Propiedad({ ...anterior, ...cambios, propietarioId });
    return this.repositorio.actualizarPropia(id, propietarioId, { nombre: validada.nombre, tipo: validada.tipo,
      direccion: validada.direccion, descripcion: validada.descripcion });
  }
  async agregarUnidades(propiedadId, propietarioId, datos) {
    await this.obtener(propiedadId, propietarioId);
    if (!Array.isArray(datos) || datos.length < 1 || datos.length > 100) {
      throw new ErrorDominio('CANTIDAD_UNIDADES_INVALIDA', 'Se permiten entre 1 y 100 unidades por solicitud.');
    }
    const unidades = datos.map((unidad) => new UnidadArrendable({ ...unidad, propiedadId }));
    if (new Set(unidades.map(({ codigo }) => codigo)).size !== unidades.length) {
      throw new ErrorDominio('CODIGO_DUPLICADO', 'Los códigos de las unidades no pueden repetirse.');
    }
    return this.repositorio.crearUnidades(propiedadId, unidades);
  }
  async listarUnidades(propiedadId, propietarioId) {
    await this.obtener(propiedadId, propietarioId);
    return this.repositorio.listarUnidades(propiedadId);
  }
  async obtenerUnidad(id, propietarioId) {
    const unidad = await this.repositorio.buscarUnidadPropia(id, propietarioId);
    if (!unidad) throw new ErrorDominio('UNIDAD_NO_ENCONTRADA', 'Unidad no encontrada.');
    return unidad;
  }
  async editarUnidad(id, propietarioId, cambios) {
    const anterior = await this.obtenerUnidad(id, propietarioId);
    const validada = new UnidadArrendable({ ...anterior, ...cambios, propiedadId: anterior.propiedadId });
    return this.repositorio.actualizarUnidadPropia(id, propietarioId, { codigo: validada.codigo, tipo: validada.tipo,
      piso: validada.piso, descripcion: validada.descripcion, canonBase: validada.canonBase, habilitada: validada.habilitada });
  }
}
