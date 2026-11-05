const accion=(fn)=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
export function crearControladorPropiedades(casoUso) {
  return {
    crearPropiedad: accion(async(req,res)=>res.status(201).json({exito:true,datos:await casoUso.crear(req.datosValidados.body,req.usuario.id)})),
    listarPropiedades: accion(async(req,res)=>res.json({exito:true,datos:await casoUso.listar(req.usuario.id)})),
    obtenerPropiedad: accion(async(req,res)=>res.json({exito:true,datos:await casoUso.obtener(req.params.id,req.usuario.id)})),
    editarPropiedad: accion(async(req,res)=>res.json({exito:true,datos:await casoUso.editar(req.params.id,req.usuario.id,req.datosValidados.body)})),
    agregarUnidades: accion(async(req,res)=>res.status(201).json({exito:true,datos:await casoUso.agregarUnidades(req.params.id,req.usuario.id,req.datosValidados.body.unidades)})),
    listarUnidades: accion(async(req,res)=>res.json({exito:true,datos:await casoUso.listarUnidades(req.params.id,req.usuario.id)})),
    obtenerUnidad: accion(async(req,res)=>res.json({exito:true,datos:await casoUso.obtenerUnidad(req.params.unidadId,req.usuario.id)})),
    editarUnidad: accion(async(req,res)=>res.json({exito:true,datos:await casoUso.editarUnidad(req.params.unidadId,req.usuario.id,req.datosValidados.body)})),
    consultarDisponibilidad: accion(async(req,res)=>{
      const {inicio,fin}=req.datosValidados.query;
      return res.json({exito:true,datos:await casoUso.disponibilidad(req.params.unidadId,req.usuario.id,new Date(inicio+'T00:00:00Z'),new Date(fin+'T00:00:00Z'))});
    })
  };
}
