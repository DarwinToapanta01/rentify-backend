import { Prisma } from '../infraestructura/cliente-generado/index.js';
import { ErrorDominio, exigir } from '../dominio/errores.js';

const fecha=(valor)=>new Date(`${valor}T00:00:00.000Z`);
const dinero=(valor)=>{ exigir(/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(valor),'DINERO_INVALIDO','Importe inválido.',400); return new Prisma.Decimal(valor); };
const serializar=(x)=>Prisma.Decimal.isDecimal(x)?x.toFixed(2):x instanceof Date?x.toISOString():Array.isArray(x)?x.map(serializar):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,serializar(v)])):x;
const participante=(contrato,id)=>contrato.arrendadorId===id||contrato.inquilinoId===id;

export class GestionarArrendamientos {
  constructor({ prisma, propiedades, finanzas, reloj=()=>new Date() }){ Object.assign(this,{prisma,propiedades,finanzas,reloj}); }
  async crearInvitacion(datos,identidad){
    exigir(identidad.capacidades.includes('ARRENDADOR'),'ACCESO_DENEGADO','Se requiere capacidad ARRENDADOR.',403);
    exigir(datos.inquilinoId!==identidad.id,'PARTICIPANTES_INVALIDOS','No puede invitarse a sí mismo.',400);
    const unidad=await this.propiedades.get(`/api/v1/unidades/${datos.unidadId}`,identidad);
    exigir(unidad?.id===datos.unidadId,'UNIDAD_NO_ENCONTRADA','La unidad no existe.',400);
    const existente=await this.prisma.invitacion.findFirst({where:{unidadId:datos.unidadId,inquilinoId:datos.inquilinoId,estado:'PENDIENTE',venceEn:{gt:this.reloj()}}});
    exigir(!existente,'INVITACION_DUPLICADA','Ya existe una invitación pendiente.');
    try { return serializar(await this.prisma.invitacion.create({data:{unidadId:datos.unidadId,arrendadorId:identidad.id,inquilinoId:datos.inquilinoId,venceEn:new Date(this.reloj().getTime()+24*3600_000)}})); }
    catch(error){ if(error.code==='P2002') throw new ErrorDominio('INVITACION_DUPLICADA','Ya existe una invitación pendiente.'); throw error; }
  }
  async listarInvitaciones(identidad){ return serializar(await this.prisma.invitacion.findMany({where:{OR:[{arrendadorId:identidad.id},{inquilinoId:identidad.id}]},orderBy:{creadaEn:'desc'}})); }
  async responderInvitacion(id,accion,identidad){ return this.prisma.$transaction(async tx=>{
    const inv=await tx.invitacion.findUnique({where:{id}}); exigir(inv,'INVITACION_NO_ENCONTRADA','Invitación no encontrada.',404);
    exigir(inv.inquilinoId===identidad.id,'ACCESO_DENEGADO','Invitación ajena.',403); exigir(inv.estado==='PENDIENTE','INVITACION_NO_PENDIENTE','Invitación ya respondida.'); exigir(inv.venceEn>this.reloj(),'INVITACION_VENCIDA','Invitación vencida.');
    return serializar(await tx.invitacion.update({where:{id},data:{estado:accion,respondidaEn:this.reloj()}})); }); }
  async cancelarInvitacion(id,identidad){ const inv=await this.prisma.invitacion.findUnique({where:{id}}); exigir(inv?.arrendadorId===identidad.id,'ACCESO_DENEGADO','Invitación ajena.',403); exigir(inv.estado==='PENDIENTE','INVITACION_NO_PENDIENTE','Invitación ya respondida.'); return serializar(await this.prisma.invitacion.update({where:{id},data:{estado:'CANCELADA',respondidaEn:this.reloj()}})); }
  async crearContrato(datos,identidad){
    exigir(identidad.capacidades.includes('ARRENDADOR'),'ACCESO_DENEGADO','Se requiere capacidad ARRENDADOR.',403);
    try { return serializar(await this.prisma.$transaction(async tx=>{
      const inv=await tx.invitacion.findUnique({where:{id:datos.invitacionId}}); exigir(inv?.arrendadorId===identidad.id,'ACCESO_DENEGADO','Invitación ajena.',403); exigir(inv.estado==='ACEPTADA','INVITACION_NO_ACEPTADA','La invitación no fue aceptada.');
      return tx.contrato.create({data:{invitacionId:inv.id,unidadId:inv.unidadId,arrendadorId:inv.arrendadorId,inquilinoId:inv.inquilinoId,inicio:fecha(datos.inicio),fin:fecha(datos.fin),canonMensual:dinero(datos.canonMensual),montoGarantia:dinero(datos.montoGarantia),diaVencimiento:datos.diaVencimiento,versionTerminos:datos.versionTerminos??'v1'}}); }));
    } catch(error){ if(error instanceof ErrorDominio) throw error; if(String(error.message).includes('contratos_unidad_periodo_excl')) throw new ErrorDominio('PERIODO_NO_DISPONIBLE','La unidad tiene un período incompatible.'); if(error.code==='P2002') throw new ErrorDominio('CONTRATO_DUPLICADO','La invitación ya tiene contrato.'); throw error; }
  }
  async obtenerContrato(id,identidad){ const contrato=await this.prisma.contrato.findUnique({where:{id},include:{ocupacion:true,renovaciones:true}}); exigir(contrato&&participante(contrato,identidad.id),'CONTRATO_NO_ENCONTRADO','Contrato no encontrado.',404); return serializar(contrato); }
  async listarContratos(identidad){ return serializar(await this.prisma.contrato.findMany({where:{OR:[{arrendadorId:identidad.id},{inquilinoId:identidad.id}]},include:{ocupacion:true},orderBy:{creadoEn:'desc'}})); }
  async aceptarCondiciones(id,identidad){ return this.cambiarContrato(id,identidad,async(tx,c)=>{ exigir(c.inquilinoId===identidad.id,'ACCESO_DENEGADO','Contrato ajeno.',403); exigir(c.estado==='PENDIENTE_ACEPTACION','TRANSICION_INVALIDA','Estado incompatible.'); return tx.contrato.update({where:{id},data:{estado:'PENDIENTE_GARANTIA',aceptadoEn:this.reloj()}}); }); }
  async activar(id,identidad){ const contrato=await this.obtenerContrato(id,identidad); exigir(contrato.arrendadorId===identidad.id,'ACCESO_DENEGADO','Contrato ajeno.',403); exigir(contrato.estado==='PENDIENTE_GARANTIA','TRANSICION_INVALIDA','Contrato no listo.'); const garantia=await this.finanzas.get(`/api/v1/contratos/${id}/garantia`,identidad); exigir(garantia.confirmadoEn,'GARANTIA_NO_CONFIRMADA','La garantía no fue confirmada.');
    return serializar(await this.prisma.$transaction(async tx=>{ const actualizado=await tx.contrato.update({where:{id},data:{estado:'ACTIVO'}}); await tx.ocupacion.create({data:{contratoId:id,unidadId:actualizado.unidadId}}); return actualizado; })); }
  async cambiarContrato(id,identidad,accion){ return serializar(await this.prisma.$transaction(async tx=>{ const c=await tx.contrato.findUnique({where:{id}}); exigir(c,'CONTRATO_NO_ENCONTRADO','Contrato no encontrado.',404); return accion(tx,c); })); }
  async proponerRenovacion(id,datos,identidad){ return serializar(await this.prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM contratos WHERE id = ${id}::uuid FOR UPDATE`;
    const c=await tx.contrato.findUnique({where:{id}}); exigir(c?.arrendadorId===identidad.id,'ACCESO_DENEGADO','Contrato ajeno.',403); exigir(c.estado==='ACTIVO','CONTRATO_NO_RENOVABLE','Solo contratos activos.'); exigir(datos.inicio===c.fin.toISOString().slice(0,10),'RENOVACION_PERIODO_INVALIDO','La renovación debe ser continua.');
    exigir(!await tx.firmaDocumento.count({where:{contratoId:id}}),'CONTRATO_FIRMADO_INMUTABLE','El contrato tiene firmas y requiere una nueva versión para renovar sus condiciones.');
    return tx.renovacion.create({data:{contratoId:id,inicio:fecha(datos.inicio),fin:fecha(datos.fin),canonMensual:dinero(datos.canonMensual),versionTerminos:datos.versionTerminos}});
  })); }
  async listarRenovaciones(id,identidad){ await this.obtenerContrato(id,identidad); return serializar(await this.prisma.renovacion.findMany({where:{contratoId:id},orderBy:{propuestaEn:'desc'}})); }
  async decidirRenovacion(id,estado,identidad){ return serializar(await this.prisma.$transaction(async tx=>{
    const anterior=await tx.renovacion.findUnique({where:{id},include:{contrato:true}}); exigir(anterior?.contrato.inquilinoId===identidad.id,'ACCESO_DENEGADO','Renovación ajena.',403);
    await tx.$queryRaw`SELECT id FROM contratos WHERE id = ${anterior.contratoId}::uuid FOR UPDATE`;
    const r=await tx.renovacion.findUnique({where:{id},include:{contrato:true}}); exigir(r.estado==='PENDIENTE','RENOVACION_NO_PENDIENTE','Ya fue decidida.');
    if(estado==='ACEPTADA') exigir(!await tx.firmaDocumento.count({where:{contratoId:r.contratoId}}),'CONTRATO_FIRMADO_INMUTABLE','El contrato tiene firmas y requiere una nueva versión para renovar sus condiciones.');
    const updated=await tx.renovacion.update({where:{id},data:{estado,decididaEn:this.reloj()}}); if(estado==='ACEPTADA') await tx.contrato.update({where:{id:r.contratoId},data:{fin:r.fin,canonMensual:r.canonMensual,versionTerminos:r.versionTerminos??r.contrato.versionTerminos}}); return updated;
  })); }
  async entrega(id,accion,identidad){ return serializar(await this.prisma.$transaction(async tx=>{ const c=await tx.contrato.findUnique({where:{id},include:{ocupacion:true}}); exigir(c&&c.ocupacion,'OCUPACION_NO_ENCONTRADA','Ocupación no encontrada.',404); if(accion==='solicitar'){exigir(c.inquilinoId===identidad.id,'ACCESO_DENEGADO','Contrato ajeno.',403); exigir(c.ocupacion.estado==='OCUPADA','TRANSICION_INVALIDA','Entrega incompatible.'); return tx.ocupacion.update({where:{contratoId:id},data:{estado:'ENTREGA_PENDIENTE',solicitadaEn:this.reloj()}});} exigir(c.arrendadorId===identidad.id,'ACCESO_DENEGADO','Contrato ajeno.',403); exigir(c.ocupacion.estado==='ENTREGA_PENDIENTE','ENTREGA_NO_SOLICITADA','Entrega no solicitada.'); return tx.ocupacion.update({where:{contratoId:id},data:{estado:'ENTREGADA',entregadaEn:this.reloj()}}); })); }
  async obtenerOcupacion(id,identidad){ await this.obtenerContrato(id,identidad); const ocupacion=await this.prisma.ocupacion.findUnique({where:{contratoId:id}}); exigir(ocupacion,'OCUPACION_NO_ENCONTRADA','Ocupación no encontrada.',404); return serializar(ocupacion); }
  async finalizar(id,identidad){ return this.cambiarContrato(id,identidad,async(tx,c)=>{ exigir(c.arrendadorId===identidad.id,'ACCESO_DENEGADO','Contrato ajeno.',403); const o=await tx.ocupacion.findUnique({where:{contratoId:id}}); exigir(c.estado==='ACTIVO'&&o?.estado==='ENTREGADA','ENTREGA_NO_CONFIRMADA','La unidad debe estar entregada.'); return tx.contrato.update({where:{id},data:{estado:'FINALIZADO'}}); }); }
}
