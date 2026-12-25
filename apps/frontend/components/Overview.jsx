'use client';
import { useState } from 'react';
import { useSincronizacion } from '@/lib/use-sincronizacion.js';
import { api,mensajeError } from '@/lib/api-client.js';
import { experiencia } from '@/lib/roles.js';
import { Card,ErrorBox,Loading,MetricCard,PageHeader,StatusBadge } from './ui.jsx';
import { ArrowRight,Building2,CalendarCheck2,FileKey2,Home,MailCheck,Receipt,WalletCards } from 'lucide-react';
const planos=resultados=>resultados.flatMap(valor=>Array.isArray(valor)?valor:[]);
export default function Overview({go,perfil}){
  const[state,setState]=useState({loading:true,error:''}),rol=experiencia(perfil);
  const {actualizar:load}=useSincronizacion(async(signal,manual)=>{
    const leer=path=>api(path,{signal});
    try{
      const [invitaciones,contratos]=await Promise.all([leer('invitaciones'),leer('contratos')]);
      if(signal.aborted)return;
      const siguiente={loading:false,error:'',invitaciones,contratos};
      if(rol==='ARRENDADOR'){
        if(state.propiedades&&!manual){
          siguiente.propiedades=state.propiedades;
          siguiente.unidades=state.unidades;
        }else{
          siguiente.propiedades=await leer('propiedades');
          siguiente.unidades=planos(await Promise.all(siguiente.propiedades.map(p=>leer(`propiedades/${p.id}/unidades`))));
        }
      }else{
        const financieros=await Promise.all(contratos.map(async contrato=>{
          const [cuotas,pagos]=await Promise.all([leer(`contratos/${contrato.id}/cuotas`),leer(`contratos/${contrato.id}/pagos`)]);
          return {cuotas,pagos};
        }));
        siguiente.cuotas=planos(financieros.map(x=>x.cuotas));
        siguiente.pagos=planos(financieros.map(x=>x.pagos));
      }
      if(!signal.aborted)setState(previo=>JSON.stringify(previo)===JSON.stringify(siguiente)?previo:siguiente);
    }catch(error){
      if(signal.aborted)return;
      if(state.loading||manual||[401,403].includes(error.status))setState({loading:false,error:mensajeError(error)});
      throw error;
    }
  },{clave:perfil.id,intervalo:30000});
  if(state.loading)return <Loading/>;if(state.error)return <ErrorBox error={state.error} retry={load}/>;
  const arrendador=rol==='ARRENDADOR';
  const metrics=arrendador?[
    [state.propiedades.length,'Propiedades',Building2,'Inmuebles registrados'],
    [state.unidades.length,'Unidades',Home,'Inventario total'],
    [state.contratos.filter(x=>x.estado==='ACTIVO').length,'Contratos activos',FileKey2,'Actualmente vigentes'],
    [state.invitaciones.filter(x=>x.estado==='PENDIENTE').length,'Invitaciones pendientes',MailCheck,'Esperando respuesta']
  ]:[
    [state.invitaciones.filter(x=>x.estado==='PENDIENTE').length,'Invitaciones recibidas',MailCheck,'Pendientes de decisión'],
    [state.contratos.filter(x=>x.estado==='ACTIVO').length,'Mis contratos',CalendarCheck2,'Contratos activos'],
    [state.cuotas.filter(x=>x.estado==='PENDIENTE').length,'Próximas cuotas',Receipt,'Pendientes de pago'],
    [state.pagos.filter(x=>x.estado==='PENDIENTE_APROBACION').length,'Pagos en revisión',WalletCards,'Esperando aprobación']
  ];
  const actions=arrendador?[['Administrar propiedades','Revise inmuebles y unidades','propiedades',Building2],['Gestionar arrendamientos','Invite y gestione contratos','arrendamientos',FileKey2],['Revisar finanzas','Cuotas, pagos y garantías','finanzas',WalletCards]]:[['Ver invitaciones','Acepte o rechace solicitudes','arrendamientos',MailCheck],['Consultar contratos','Revise sus acuerdos activos','arrendamientos',FileKey2],['Gestionar pagos','Consulte cuotas y pagos','finanzas',WalletCards]];
  return <div className="space-y-7"><PageHeader eyebrow="Resumen" title={arrendador?'Bienvenido a su cartera':'Bienvenido a Rentify'} description={arrendador?'Controle propiedades, ocupación y finanzas desde un solo lugar.':'Consulte sus contratos, invitaciones y pagos pendientes.'}/>
    <section className="relative overflow-hidden rounded-2xl bg-[#172027] p-6 sm:p-8 text-white shadow-lg"><div className="relative z-10 max-w-2xl"><p className="text-emerald-300 text-sm font-bold">{arrendador?'Gestión inmobiliaria':'Su espacio de alquiler'}</p><h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">{arrendador?'Una visión clara de cada arrendamiento.':'Todo lo importante, siempre a mano.'}</h2><p className="text-slate-300 mt-3 text-sm sm:text-base">{arrendador?'Revise sus indicadores y continúe con las tareas que requieren atención.':'Manténgase al día con invitaciones, contratos y obligaciones financieras.'}</p></div><div className="absolute -right-16 -top-20 w-72 h-72 rounded-full bg-emerald-500/15"/><div className="absolute right-24 -bottom-24 w-48 h-48 rounded-full bg-emerald-400/10"/></section>
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{metrics.map(([value,label,Icon,hint])=><MetricCard key={label} value={value} label={label} icon={Icon} hint={hint}/>)}</div>
    <Card title="Acciones rápidas" subtitle="Acceda directamente a las tareas más frecuentes"><div className="grid md:grid-cols-3 gap-4">{actions.map(([label,description,id,Icon])=><button key={label} onClick={()=>go(id)} className="group text-left border border-slate-200 rounded-xl p-4 hover:border-emerald-300 hover:shadow-md transition bg-white"><span className="metric-icon"><Icon size={19}/></span><p className="font-extrabold text-slate-800 mt-4">{label}</p><p className="text-sm text-slate-500 mt-1">{description}</p><span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 mt-4">Abrir <ArrowRight className="group-hover:translate-x-1 transition" size={16}/></span></button>)}</div></Card>
    {arrendador&&state.propiedades.length>0&&<Card title="Propiedades recientes" subtitle="Últimos inmuebles de su cartera"><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{state.propiedades.slice(0,3).map(p=><button key={p.id} onClick={()=>go('propiedades')} className="text-left rounded-xl border border-slate-200 p-4 hover:bg-slate-50"><div className="flex justify-between gap-3"><p className="font-bold text-slate-800 truncate">{p.nombre}</p><StatusBadge>{p.tipo}</StatusBadge></div><p className="text-sm text-slate-500 mt-2 truncate">{p.direccion}</p></button>)}</div></Card>}
  </div>;
}
