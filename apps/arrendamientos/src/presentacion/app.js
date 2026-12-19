import express from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import { crearMiddlewareContextoInterno } from '@rentify/service-auth';

const uuid=z.uuid(), fecha=z.iso.date(), monto=z.string().regex(/^(0|[1-9]\d*)(\.\d{1,2})?$/);
const invitacion=z.strictObject({unidadId:uuid,inquilinoId:uuid});
const contrato=z.strictObject({invitacionId:uuid,inicio:fecha,fin:fecha,canonMensual:monto,montoGarantia:monto,diaVencimiento:z.int().min(1).max(28),versionTerminos:z.string().max(50).optional()}).refine(x=>x.fin>x.inicio);
const renovacion=z.strictObject({inicio:fecha,fin:fecha,canonMensual:monto,versionTerminos:z.string().max(50).optional()}).refine(x=>x.fin>x.inicio);
const accion=(fn)=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
const validar=(schema)=>(req,res,next)=>{const r=schema.safeParse(req.body);if(!r.success)return res.status(400).json({exito:false,codigo:'DATOS_INVALIDOS',detalles:r.error.issues});req.datos=r.data;next();};

export function crearApp({gestion,secret,listo=()=>true,documentos=null}){
 const app=express();app.disable('x-powered-by');app.use(helmet());app.use(express.json({limit:'256kb'}));app.get('/health',(_q,r)=>r.status(listo()?200:503).json({status:listo()?'ok':'unavailable',service:'arrendamientos'}));
 app.use('/api/v1',crearMiddlewareContextoInterno({secret}));
 app.post('/api/v1/invitaciones',validar(invitacion),accion(async(q,r)=>r.status(201).json({exito:true,datos:await gestion.crearInvitacion(q.datos,q.usuario)})));
 app.get('/api/v1/invitaciones',accion(async(q,r)=>r.json({exito:true,datos:await gestion.listarInvitaciones(q.usuario)})));
 app.get('/api/v1/invitaciones/mias',accion(async(q,r)=>r.json({exito:true,datos:await gestion.listarInvitaciones(q.usuario)})));
 app.post('/api/v1/invitaciones/:id/aceptar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.responderInvitacion(q.params.id,'ACEPTADA',q.usuario)})));
 app.post('/api/v1/invitaciones/:id/rechazar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.responderInvitacion(q.params.id,'RECHAZADA',q.usuario)})));
 app.post('/api/v1/invitaciones/:id/cancelar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.cancelarInvitacion(q.params.id,q.usuario)})));
 app.post('/api/v1/contratos',validar(contrato),accion(async(q,r)=>r.status(201).json({exito:true,datos:await gestion.crearContrato(q.datos,q.usuario)})));
 app.get('/api/v1/contratos',accion(async(q,r)=>r.json({exito:true,datos:await gestion.listarContratos(q.usuario)})));
 app.get('/api/v1/contratos/:id',accion(async(q,r)=>r.json({exito:true,datos:await gestion.obtenerContrato(q.params.id,q.usuario)})));
 app.post('/api/v1/contratos/:id/documento',accion(async(q,r)=>{
   const contrato=await gestion.obtenerContrato(q.params.id,q.usuario);
   if(!documentos)return r.status(503).json({exito:false,codigo:'DOCUMENTOS_NO_DISPONIBLES',mensaje:'La generación de documentos no está configurada.'});
   const datos=await documentos.generar(contrato,q.usuario);
   return r.status(201).json({exito:true,datos});
 }));
 app.get('/api/v1/contratos/:id/documento',accion(async(q,r)=>{
   const contrato=await gestion.obtenerContrato(q.params.id,q.usuario);
   if(!documentos)return r.status(503).json({exito:false,codigo:'DOCUMENTOS_NO_DISPONIBLES',mensaje:'La descarga de documentos no está configurada.'});
   const documento=await documentos.descargar(contrato,q.usuario);
   r.set('Content-Type','application/pdf').set('Content-Disposition','attachment; filename="contrato.pdf"').set('Cache-Control','private, no-store');
   return r.send(documento);
 }));
 app.post('/api/v1/contratos/:id/aceptar-condiciones',accion(async(q,r)=>r.json({exito:true,datos:await gestion.aceptarCondiciones(q.params.id,q.usuario)})));
 app.post('/api/v1/contratos/:id/activar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.activar(q.params.id,q.usuario)})));
 app.post('/api/v1/contratos/:id/finalizar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.finalizar(q.params.id,q.usuario)})));
 app.post('/api/v1/contratos/:id/renovaciones',validar(renovacion),accion(async(q,r)=>r.status(201).json({exito:true,datos:await gestion.proponerRenovacion(q.params.id,q.datos,q.usuario)})));
 app.get('/api/v1/contratos/:id/renovaciones',accion(async(q,r)=>r.json({exito:true,datos:await gestion.listarRenovaciones(q.params.id,q.usuario)})));
 app.post('/api/v1/renovaciones/:id/aceptar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.decidirRenovacion(q.params.id,'ACEPTADA',q.usuario)})));
 app.post('/api/v1/renovaciones/:id/rechazar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.decidirRenovacion(q.params.id,'RECHAZADA',q.usuario)})));
 app.post('/api/v1/contratos/:id/entrega/solicitar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.entrega(q.params.id,'solicitar',q.usuario)})));
 app.post('/api/v1/contratos/:id/entrega/confirmar',accion(async(q,r)=>r.json({exito:true,datos:await gestion.entrega(q.params.id,'confirmar',q.usuario)})));
 app.get('/api/v1/contratos/:id/ocupacion',accion(async(q,r)=>r.json({exito:true,datos:await gestion.obtenerOcupacion(q.params.id,q.usuario)})));
 app.use((q,r)=>r.status(404).json({exito:false,codigo:'RUTA_NO_ENCONTRADA'}));
 app.use((e,q,r,n)=>r.status(e.status??(e.name==='PrismaClientKnownRequestError'?409:500)).json({exito:false,codigo:e.codigo??'ERROR_INTERNO',mensaje:e.codigo?e.message:'Error interno.'}));return app;
}
