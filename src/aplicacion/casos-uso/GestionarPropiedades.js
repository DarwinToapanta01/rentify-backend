import { Propiedad } from '../../dominio/entidades/Propiedad.js';
import { UnidadArrendable } from '../../dominio/entidades/UnidadArrendable.js';
import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
export class GestionarPropiedades {
  constructor(repositorio){this.repositorio=repositorio;}
  async crear(datos,arrendadorId){
    const propiedad=new Propiedad({...datos,arrendadorId});
    return this.repositorio.crear(propiedad);
  }
  listar(arrendadorId){return this.repositorio.listarPorArrendador(arrendadorId);}
  async obtener(id,arrendadorId){return this.exigirPropia(id,arrendadorId);}
  async exigirPropia(id,arrendadorId){
    const propiedad=await this.repositorio.buscarPropia(id,arrendadorId);
    if(!propiedad)throw new ErrorDominio('PROPIEDAD_NO_ENCONTRADA','Propiedad no encontrada.');
    return propiedad;
  }
  async editar(id,arrendadorId,cambios){
    const anterior=await this.exigirPropia(id,arrendadorId);
    const validada=new Propiedad({...anterior,...cambios,arrendadorId});
    return this.repositorio.actualizarPropia(id,arrendadorId,{nombre:validada.nombre,tipo:validada.tipo,direccion:validada.direccion,descripcion:validada.descripcion});
  }
  async agregarUnidades(propiedadId,arrendadorId,datos){
    await this.exigirPropia(propiedadId,arrendadorId);
    if (!Array.isArray(datos)||datos.length===0||datos.length>100) throw new ErrorDominio('CANTIDAD_UNIDADES_INVALIDA','Se permiten entre 1 y 100 unidades por solicitud.');
    const unidades=datos.map(u=>new UnidadArrendable({...u,propiedadId}));
    const codigos=unidades.map(u=>u.codigo);
    if(new Set(codigos).size!==codigos.length)throw new ErrorDominio('CODIGO_DUPLICADO','Los códigos de las unidades no pueden repetirse.');
    return this.repositorio.crearUnidades(propiedadId,unidades);
  }
  async listarUnidades(propiedadId,arrendadorId){
    await this.exigirPropia(propiedadId,arrendadorId);
    return this.repositorio.listarUnidades(propiedadId);
  }
  async obtenerUnidad(unidadId,arrendadorId){
    const unidad=await this.repositorio.buscarUnidadPropia(unidadId,arrendadorId);
    if(!unidad)throw new ErrorDominio('UNIDAD_NO_ENCONTRADA','Unidad no encontrada.');
    return unidad;
  }
  async editarUnidad(unidadId,arrendadorId,cambios){
    const actual=await this.obtenerUnidad(unidadId,arrendadorId);
    const validada=new UnidadArrendable({...actual,...cambios,propiedadId:actual.propiedadId});
    return this.repositorio.actualizarUnidadPropia(unidadId,arrendadorId,{
      codigo:validada.codigo,tipo:validada.tipo,piso:validada.piso,descripcion:validada.descripcion,
      canonBase:validada.canonBase,habilitada:validada.habilitada
    });
  }
  async disponibilidad(unidadId,arrendadorId,inicio,fin){
    const unidad=await this.obtenerUnidad(unidadId,arrendadorId);
    if(!unidad.habilitada) return {disponible:false,motivo:'UNIDAD_DESHABILITADA'};
    const ocupaciones=await this.repositorio.consultarOcupacionesNoResueltas(unidadId);
    if(ocupaciones.length) return {disponible:false,motivo:'OCUPACION_NO_RESUELTA'};
    const contratos=await this.repositorio.consultarContratosSolapados(unidadId,inicio,fin);
    return {disponible:contratos.length===0,motivo:contratos.length?'CONTRATO_SOLAPADO':null};
  }
}
