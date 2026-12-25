'use client';
import { useMemo,useRef,useState } from 'react';
import { Eye,Plus,RefreshCw,Search } from 'lucide-react';
import { api,mensajeError } from '@/lib/api-client.js';
import { moneda,fechaCorta } from '@/lib/format.js';
import { tieneCapacidad } from '@/lib/roles.js';
import { permisosDocumento } from '@/lib/contract-document.js';
import { puedeConfirmarInvitacion,unidadesHabilitadas } from '@/lib/invitacion.js';
import { Card,Empty,ErrorBox,Field,Loading,Modal,PageHeader,StatusBadge } from './ui.jsx';
import { useToast } from './ToastProvider.jsx';
import { useConfirmDialog } from './ConfirmDialog.jsx';
import { useSincronizacion } from '@/lib/use-sincronizacion.js';
import ContractJourney from './ContractJourney.jsx';
import ContractDocument from './ContractDocument.jsx';
const inicial={properties:[],propertyId:'',units:[],unitId:'',email:'',tenant:null,loading:false};
export default function Leases({perfil}){
  const[data,setData]=useState(null),[error,setError]=useState(''),[modal,setModal]=useState(''),[saving,setSaving]=useState(false),[invite,setInvite]=useState(inicial),[detail,setDetail]=useState(null),toast=useToast(),esArrendador=tieneCapacidad(perfil,'ARRENDADOR');
  const consultaDetalle=useRef(0), solicitarConfirmacion=useConfirmDialog();
  const sync=useSincronizacion(async(signal,manual)=>{
    try{
      const [invitaciones,contratos]=await Promise.all([api('invitaciones',{signal}),api('contratos',{signal})]);
      if(signal.aborted)return;
      const propios=contratos.filter(c=>permisosDocumento(c,perfil).consultar);
      const siguiente={invitaciones,contratos:propios};
      setData(previo=>JSON.stringify(previo)===JSON.stringify(siguiente)?previo:siguiente);
      setDetail(previo=>{
        if(!previo?.contrato)return previo;
        const contrato=propios.find(c=>c.id===previo.contrato.id);
        if(!contrato)return {error:'El contrato ya no está disponible para su cuenta.'};
        const invitacion=invitaciones.find(i=>i.id===contrato.invitacionId);
        const actualizado={...previo,contrato:{...previo.contrato,...contrato},invitacion};
        return JSON.stringify(previo)===JSON.stringify(actualizado)?previo:actualizado;
      });
      if(manual||!data)setError('');
    }catch(e){
      if(signal.aborted)return;
      if([401,403].includes(e.status)){setData(null);setDetail(null);setModal('');}
      if(manual||!data||[401,403].includes(e.status))setError(mensajeError(e));
      throw e;
    }
  },{clave:perfil.id});
  const load=sync.actualizar;
  const detalleId=detail?.contrato?.id;
  const seguimiento=useSincronizacion(async(signal,manual)=>{
    try{
      const leer=tipo=>api(`contratos/${detalleId}/${tipo}`,{signal});
      const [garantia,cuotas,pagos]=await Promise.all([leer('garantia').catch(e=>e.status===404?null:Promise.reject(e)),leer('cuotas'),leer('pagos')]);
      if(signal.aborted)return;
      setDetail(previo=>{
        if(previo?.contrato?.id!==detalleId)return previo;
        const siguiente={...previo,loadingSeguimiento:false,errorSeguimiento:null,garantia,cuotas,pagos};
        return JSON.stringify(previo)===JSON.stringify(siguiente)?previo:siguiente;
      });
    }catch(e){
      if(signal.aborted)return;
      if([401,403].includes(e.status))setDetail({error:mensajeError(e)});
      else if(manual||detail.loadingSeguimiento)setDetail(previo=>previo?.contrato?.id===detalleId?{...previo,loadingSeguimiento:false,errorSeguimiento:mensajeError(e)}:previo);
      throw e;
    }
  },{clave:detalleId,activo:Boolean(detalleId),intervalo:20000});
  const abrirDetalle=async id=>{
    const consulta=++consultaDetalle.current;
    setModal('detail');
    setDetail({loading:true});
    try{
      const contrato=await api(`contratos/${id}`);
      if(consulta!==consultaDetalle.current)return;
      if(!permisosDocumento(contrato,perfil).consultar){setDetail({error:'El contrato no está disponible para su cuenta.'});return;}
      const invitacion=data?.invitaciones.find(i=>i.id===contrato.invitacionId);
      setDetail({contrato,invitacion,loadingSeguimiento:true});
    }catch(e){if(consulta===consultaDetalle.current)setDetail({error:mensajeError(e)});}
  };
  const accepted=useMemo(()=>data?.invitaciones.filter(i=>i.estado==='ACEPTADA'&&i.arrendadorId===perfil.id&&!data.contratos.some(c=>c.invitacionId===i.id))||[],[data,perfil.id]);
  const abrirInvitacion=async()=>{setError('');setInvite({...inicial,loading:true});setModal('invite');try{setInvite({...inicial,properties:await api('propiedades'),loading:false});}catch(e){const m=mensajeError(e);setError(m);toast.error(m);setModal('');}};
  const seleccionarPropiedad=async propertyId=>{setInvite(a=>({...a,propertyId,unitId:'',units:[],loading:true}));try{const units=unidadesHabilitadas(await api(`propiedades/${propertyId}/unidades`));setInvite(a=>({...a,units,loading:false}));}catch(e){const m=mensajeError(e);setError(m);toast.error(m);setInvite(a=>({...a,loading:false}));}};
  const buscarArrendatario=async()=>{if(!invite.email||invite.loading)return;setInvite(a=>({...a,loading:true,tenant:null}));try{const tenant=await api('usuarios/resolver-arrendatario',{method:'POST',body:{correo:invite.email}});setInvite(a=>({...a,tenant,loading:false}));toast.success('Arrendatario encontrado. Revise los datos.');}catch(e){setInvite(a=>({...a,loading:false}));toast.error(mensajeError(e));}};
  const crearInvitacion=async()=>{if(saving||!puedeConfirmarInvitacion(invite))return;sync.pausar();setSaving(true);try{await api('invitaciones',{method:'POST',body:{unidadId:invite.unitId,inquilinoId:invite.tenant.id}});setModal('');setInvite(inicial);toast.success('Invitación registrada correctamente.');await load();}catch(e){const m=mensajeError(e);setError(m);toast.error(m);}finally{setSaving(false);sync.reanudar();}};
  const action=async(path,mensaje,confirmacion)=>{
    if(saving)return;
    const ejecutar=async()=>{
      setSaving(true);setError('');sync.pausar();
      try{await api(path,{method:'POST'});toast.success(mensaje);await load();}
      catch(e){const m=mensajeError(e);setError(m);toast.error(m);}
      finally{setSaving(false);sync.reanudar();}
    };
    if(confirmacion)solicitarConfirmacion(confirmacion,ejecutar);else await ejecutar();
  };
  const contract=async event=>{event.preventDefault();if(saving)return;sync.pausar();setSaving(true);const f=new FormData(event.currentTarget);try{await api('contratos',{method:'POST',body:{invitacionId:f.get('invitacionId'),inicio:f.get('inicio'),fin:f.get('fin'),canonMensual:f.get('canonMensual'),montoGarantia:f.get('montoGarantia'),diaVencimiento:Number(f.get('diaVencimiento')),versionTerminos:'v1'}});setModal('');toast.success('Contrato creado correctamente.');await load();}catch(e){const m=mensajeError(e);setError(m);toast.error(m);}finally{setSaving(false);sync.reanudar();}};
  if(!data&&!error)return <Loading/>;
  const propiedad=invite.properties.find(p=>p.id===invite.propertyId),unidad=invite.units.find(u=>u.id===invite.unitId);
  const accionesContrato=c=><>{c.estado==='PENDIENTE_ACEPTACION'&&c.inquilinoId===perfil.id&&<button disabled={saving} className="btn btn-primary" onClick={()=>action(`contratos/${c.id}/aceptar-condiciones`,'Condiciones aceptadas.')}>Aceptar condiciones</button>}{c.estado==='PENDIENTE_GARANTIA'&&c.arrendadorId===perfil.id&&<button disabled={saving} className="btn btn-primary" onClick={()=>action(`contratos/${c.id}/activar`,'Contrato activado.')}>Activar tras garantía</button>}{c.estado==='ACTIVO'&&c.inquilinoId===perfil.id&&c.ocupacion?.estado==='OCUPADA'&&<button disabled={saving} className="btn btn-secondary" onClick={()=>action(`contratos/${c.id}/entrega/solicitar`,'Entrega solicitada.')}>Solicitar entrega</button>}{c.estado==='ACTIVO'&&c.arrendadorId===perfil.id&&c.ocupacion?.estado==='ENTREGA_PENDIENTE'&&<button disabled={saving} className="btn btn-secondary" onClick={()=>action(`contratos/${c.id}/entrega/confirmar`,'Entrega confirmada.',{titulo:'Confirmar entrega',descripcion:'¿Confirma que recibió la unidad?',etiqueta:'Confirmar entrega'})}>Confirmar entrega</button>}{c.estado==='ACTIVO'&&c.arrendadorId===perfil.id&&c.ocupacion?.estado==='ENTREGADA'&&<button disabled={saving} className="btn btn-danger" onClick={()=>action(`contratos/${c.id}/finalizar`,'Contrato finalizado.',{titulo:'Finalizar contrato',descripcion:'Esta acción finalizará el contrato. ¿Desea continuar?',etiqueta:'Finalizar contrato',peligro:true})}>Finalizar contrato</button>}</>;
  return <div className="space-y-7"><PageHeader eyebrow="Operación" title={esArrendador?'Arrendamientos':'Mis invitaciones y contratos'} description="Gestione invitaciones y el ciclo de sus contratos." actions={esArrendador&&<><button className="btn btn-secondary" onClick={()=>setModal('contract')} disabled={!accepted.length}><Plus size={16}/>Nuevo contrato</button><button className="btn btn-primary" onClick={abrirInvitacion}><Plus size={16}/>Nueva invitación</button></>}/>{error&&<ErrorBox error={error} retry={load}/>}
    <Card title="Invitaciones" subtitle="Solicitudes de arrendamiento y su estado actual" action={<button className="icon-button" aria-label="Actualizar invitaciones" onClick={load}><RefreshCw size={17}/></button>}>{!data?.invitaciones.length?<Empty>No hay invitaciones todavía.</Empty>:<div className="table-wrap"><table><thead><tr><th>Referencia</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{data.invitaciones.map((i,index)=><tr key={i.id}><td><b className="text-slate-800">Invitación {index+1}</b><p className="text-xs text-slate-500 mt-1">Unidad asociada</p></td><td><StatusBadge>{i.estado}</StatusBadge></td><td><div className="flex flex-wrap gap-2">{i.estado==='PENDIENTE'&&i.inquilinoId===perfil.id&&<><button disabled={saving} className="btn btn-primary" onClick={()=>action(`invitaciones/${i.id}/aceptar`,'Invitación aceptada.')}>Aceptar</button><button disabled={saving} className="btn btn-danger" onClick={()=>action(`invitaciones/${i.id}/rechazar`,'Invitación rechazada.',{titulo:'Rechazar invitación',descripcion:'¿Desea rechazar esta invitación?',etiqueta:'Rechazar invitación',peligro:true})}>Rechazar</button></>}{i.estado==='PENDIENTE'&&i.arrendadorId===perfil.id&&<button disabled={saving} className="btn btn-danger" onClick={()=>action(`invitaciones/${i.id}/cancelar`,'Invitación cancelada.',{titulo:'Cancelar invitación',descripcion:'¿Desea cancelar esta invitación?',etiqueta:'Cancelar invitación',peligro:true})}>Cancelar</button>}</div></td></tr>)}</tbody></table></div>}</Card>
    <Card title="Contratos" subtitle="Fechas, canon y seguimiento completo del proceso">{!data?.contratos.length?<Empty>No hay contratos registrados.</Empty>:<div className="grid lg:grid-cols-2 gap-4">{data.contratos.map((c,index)=><article key={c.id} className="border border-slate-200 bg-white rounded-xl p-5 hover:shadow-md transition"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Contrato {index+1}</p><p className="font-extrabold text-slate-800 mt-1">{fechaCorta(c.inicio)} — {fechaCorta(c.fin)}</p><p className="text-sm text-slate-500 mt-2">Canon mensual <b className="text-slate-800">{moneda(c.canonMensual)}</b></p></div><StatusBadge>{c.estado}</StatusBadge></div><div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-100"><button className="btn btn-secondary" onClick={()=>abrirDetalle(c.id)}><Eye size={16}/>Ver seguimiento</button>{accionesContrato(c)}</div></article>)}</div>}</Card>
    {modal==='invite'&&<Modal title="Crear invitación" close={()=>!saving&&setModal('')}><div className="space-y-4">{invite.loading&&<p className="text-sm text-slate-500">Consultando información…</p>}<Field label="Propiedad"><select className="field" value={invite.propertyId} onChange={e=>seleccionarPropiedad(e.target.value)}><option value="">Seleccione una propiedad</option>{invite.properties.map(p=><option key={p.id} value={p.id}>{p.nombre} · {p.direccion}</option>)}</select></Field><Field label="Unidad"><select className="field" value={invite.unitId} disabled={!invite.propertyId||invite.loading} onChange={e=>setInvite(a=>({...a,unitId:e.target.value}))}><option value="">Seleccione una unidad</option>{invite.units.map(u=><option key={u.id} value={u.id}>{u.codigo} · {u.tipo} · {moneda(u.canonBase)}</option>)}</select></Field><Field label="Correo del arrendatario" hint="La búsqueda requiere el correo exacto de una cuenta habilitada."><div className="flex flex-col sm:flex-row gap-2"><input className="field" type="email" value={invite.email} onChange={e=>setInvite(a=>({...a,email:e.target.value,tenant:null}))} placeholder="persona@ejemplo.com"/><button type="button" disabled={!invite.email||invite.loading} className="btn btn-secondary" onClick={buscarArrendatario}><Search size={16}/>Buscar</button></div></Field>{invite.tenant&&unidad&&<div className="notice"><b>Confirme la invitación</b><p className="mt-2 text-sm">{propiedad?.nombre} · Unidad {unidad.codigo}</p><p className="text-sm">{unidad.tipo.replaceAll('_',' ')} · {moneda(unidad.canonBase)}</p><p className="mt-2 text-sm">Arrendatario: {[invite.tenant.nombre,invite.tenant.apellido].filter(Boolean).join(' ')||'Perfil sin nombre'} · {invite.email}</p></div>}<div className="flex justify-end gap-2 pt-2"><button className="btn btn-secondary" onClick={()=>setModal('')}>Cancelar</button><button disabled={!invite.tenant||!unidad||saving} className="btn btn-primary" onClick={crearInvitacion}>{saving?'Registrando…':'Confirmar invitación'}</button></div></div></Modal>}
    {modal==='contract'&&<Modal title="Crear contrato" close={()=>!saving&&setModal('')}><form onSubmit={contract} className="grid md:grid-cols-2 gap-4"><Field label="Invitación aceptada"><select className="field" name="invitacionId">{accepted.map((i,index)=><option key={i.id} value={i.id}>Invitación aceptada {index+1}</option>)}</select></Field><Field label="Día de vencimiento"><input className="field" name="diaVencimiento" type="number" min="1" max="28" required/></Field><Field label="Inicio"><input className="field" name="inicio" type="date" required/></Field><Field label="Fin"><input className="field" name="fin" type="date" required/></Field><Field label="Canon mensual"><input className="field" name="canonMensual" pattern="[0-9]+(\.[0-9]{1,2})?" required placeholder="0.00"/></Field><Field label="Garantía exigida"><input className="field" name="montoGarantia" pattern="[0-9]+(\.[0-9]{1,2})?" required placeholder="0.00"/></Field><div className="md:col-span-2 flex justify-end gap-2 pt-2"><button type="button" className="btn btn-secondary" onClick={()=>setModal('')}>Cancelar</button><button disabled={saving} className="btn btn-primary">{saving?'Creando…':'Crear contrato'}</button></div></form></Modal>}
    {modal==='detail'&&<Modal wide title="Seguimiento del contrato" close={()=>{if(!saving){consultaDetalle.current++;setModal('');setDetail(null);}}}>{detail?.loading?<Loading label="Consultando el contrato…"/>:detail?.error?<ErrorBox error={detail.error}/>:detail?.contrato&&<div className="space-y-6 min-w-0"><ContractDocument key={detail.contrato.id} contrato={detail.contrato} perfil={perfil}/>{detail.loadingSeguimiento?<Loading label="Consultando el proceso contractual…"/>:detail.errorSeguimiento?<ErrorBox error={detail.errorSeguimiento} retry={seguimiento.actualizar}/>:<ContractJourney {...detail} actions={accionesContrato(detail.contrato)}/>}</div>}</Modal>}
  </div>;
}
