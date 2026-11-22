import { RepositorioPropiedades } from '../../aplicacion/puertos/RepositorioPropiedades.js';
export class RepositorioPropiedadesPrisma extends RepositorioPropiedades {
  constructor(prisma){super();this.db=prisma;}
  crear(propiedad){return this.db.propiedad.create({data:{arrendadorId:propiedad.arrendadorId,nombre:propiedad.nombre,tipo:propiedad.tipo,direccion:propiedad.direccion,descripcion:propiedad.descripcion}});}
  listarPorArrendador(id){return this.db.propiedad.findMany({where:{arrendadorId:id},include:{_count:{select:{unidades:true}}},orderBy:{creadoEn:'desc'}});}
  buscarPropia(id,arrendadorId){return this.db.propiedad.findFirst({where:{id,arrendadorId}});}
  async actualizarPropia(id,arrendadorId,cambios){
    const resultado=await this.db.propiedad.updateMany({where:{id,arrendadorId},data:cambios});
    return resultado.count?this.buscarPropia(id,arrendadorId):null;
  }
  crearUnidades(propiedadId,unidades){
    return this.db.$transaction(async tx=>{
      const codigos=unidades.map(u=>u.codigo);
      const previas=await tx.unidadArrendable.findMany({where:{propiedadId,codigo:{in:codigos}},select:{codigo:true}});
      if(previas.length){const error=new Error('Ya existe un código en la propiedad.');error.code='P2002';throw error;}
      // createMany es atómico y el índice único protege solicitudes concurrentes.
      await tx.unidadArrendable.createMany({data:unidades.map(u=>({propiedadId,codigo:u.codigo,tipo:u.tipo,piso:u.piso,descripcion:u.descripcion,canonBase:u.canonBase,habilitada:u.habilitada}))});
      return tx.unidadArrendable.findMany({where:{propiedadId,codigo:{in:codigos}},orderBy:{codigo:'asc'}});
    });
  }
  listarUnidades(propiedadId){return this.db.unidadArrendable.findMany({where:{propiedadId},orderBy:{codigo:'asc'}});}
  buscarUnidadPropia(id,arrendadorId){return this.db.unidadArrendable.findFirst({where:{id,propiedad:{arrendadorId}}});}
  async actualizarUnidadPropia(id,arrendadorId,cambios){
    const r=await this.db.unidadArrendable.updateMany({where:{id,propiedad:{arrendadorId}},data:cambios});
    return r.count?this.buscarUnidadPropia(id,arrendadorId):null;
  }
  consultarContratosSolapados(unidadId,inicio,fin){
    return this.db.contrato.findMany({where:{unidadId,estado:{in:['PENDIENTE_ACEPTACION','PENDIENTE_GARANTIA','ACTIVO']},inicio:{lt:fin},fin:{gt:inicio}},select:{id:true}});
  }
  consultarOcupacionesNoResueltas(unidadId){
    return this.db.ocupacionContrato.findMany({where:{unidadId,estado:{not:'ENTREGADA'}},select:{id:true,contratoId:true,estado:true}});
  }
}
