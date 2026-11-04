import { GestionarPropiedades } from '../../aplicacion/casos-uso/GestionarPropiedades.js';
import { RepositorioPropiedadesPrisma } from '../../infraestructura/repositorios/RepositorioPropiedadesPrisma.js';
import { obtenerPrisma } from '../../infraestructura/persistencia/clientePrisma.js';
const caso=()=>new GestionarPropiedades(new RepositorioPropiedadesPrisma(obtenerPrisma()));
const accion=(fn)=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
export const crearPropiedad=accion(async(req,res)=>res.status(201).json({exito:true,datos:await caso().crear(req.datosValidados.body,req.usuario.id)}));
export const listarPropiedades=accion(async(req,res)=>res.json({exito:true,datos:await caso().listar(req.usuario.id)}));
export const obtenerPropiedad=accion(async(req,res)=>res.json({exito:true,datos:await caso().obtener(req.params.id,req.usuario.id)}));
export const editarPropiedad=accion(async(req,res)=>res.json({exito:true,datos:await caso().editar(req.params.id,req.usuario.id,req.datosValidados.body)}));
export const agregarUnidades=accion(async(req,res)=>res.status(201).json({exito:true,datos:await caso().agregarUnidades(req.params.id,req.usuario.id,req.datosValidados.body.unidades)}));
export const listarUnidades=accion(async(req,res)=>res.json({exito:true,datos:await caso().listarUnidades(req.params.id,req.usuario.id)}));
export const obtenerUnidad=accion(async(req,res)=>res.json({exito:true,datos:await caso().obtenerUnidad(req.params.unidadId,req.usuario.id)}));
export const editarUnidad=accion(async(req,res)=>res.json({exito:true,datos:await caso().editarUnidad(req.params.unidadId,req.usuario.id,req.datosValidados.body)}));
export const consultarDisponibilidad=accion(async(req,res)=>{
  const {inicio,fin}=req.datosValidados.query;
  return res.json({exito:true,datos:await caso().disponibilidad(req.params.unidadId,req.usuario.id,new Date(inicio+'T00:00:00Z'),new Date(fin+'T00:00:00Z'))});
});
