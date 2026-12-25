'use client';
import { useState } from 'react';
import { useSincronizacion } from '@/lib/use-sincronizacion.js';
import { BadgeDollarSign,CalendarDays,Plus,RefreshCw,ShieldCheck,WalletCards } from 'lucide-react';
import { api,mensajeError } from '@/lib/api-client.js';
import { moneda } from '@/lib/format.js';
import { Card,Empty,ErrorBox,Field,Loading,MetricCard,Modal,PageHeader,StatusBadge } from './ui.jsx';
import { useToast } from './ToastProvider.jsx';
import { useConfirmDialog } from './ConfirmDialog.jsx';
import DueCalendar from './DueCalendar.jsx';
export default function Finance({perfil}){
  const[contracts,setContracts]=useState(null),[selected,setSelected]=useState(''),[detail,setDetail]=useState(null),[error,setError]=useState(''),[modal,setModal]=useState(''),[target,setTarget]=useState(null),[saving,setSaving]=useState(false),toast=useToast(),solicitarConfirmacion=useConfirmDialog();
  const base=useSincronizacion(async(signal,manual)=>{
    try{
      const data=await api('contratos',{signal});
      if(signal.aborted)return;
      setContracts(previo=>JSON.stringify(previo)===JSON.stringify(data)?previo:data);
      if(!contracts&&data[0])setSelected(data[0].id);
      if(selected&&!data.some(c=>c.id===selected)){setSelected('');setDetail(null);setModal('');}
      if(manual||!contracts)setError('');
    }catch(e){
      if(signal.aborted)return;
      if([401,403].includes(e.status)){setContracts(null);setDetail(null);setModal('');}
      if(manual||!contracts||[401,403].includes(e.status))setError(mensajeError(e));
      throw e;
    }
  },{clave:perfil.id});
  const financiero=useSincronizacion(async(signal,manual)=>{
    try{
      const leer=tipo=>api(`contratos/${selected}/${tipo}`,{signal});
      const [cuotas,pagos,cargos,garantia]=await Promise.all([leer('cuotas'),leer('pagos'),leer('cargos'),leer('garantia').catch(e=>e.status===404?null:Promise.reject(e))]);
      if(signal.aborted)return;
      const cambio=JSON.stringify(detail?.cuotas)!==JSON.stringify(cuotas);
      const moras=manual||cambio?Object.fromEntries(await Promise.all(cuotas.map(async cuota=>[cuota.id,await api(`cuotas/${cuota.id}/mora`,{signal})]))):detail.moras;
      if(signal.aborted)return;
      const siguiente={cuotas,pagos,cargos,garantia,moras};
      setDetail(previo=>JSON.stringify(previo)===JSON.stringify(siguiente)?previo:siguiente);
      if(manual||!detail)setError('');
    }catch(e){
      if(signal.aborted)return;
      if([401,403,404].includes(e.status)){setDetail(null);setModal('');}
      if(manual||!detail||[401,403,404].includes(e.status))setError(mensajeError(e));
      throw e;
    }
  },{clave:selected,activo:Boolean(selected),intervalo:20000});
  const loadBase=base.actualizar,loadDetail=financiero.actualizar;
  const post=async(path,body,mensaje='Operación completada.')=>{
    if(saving)return;
    setSaving(true);setError('');base.pausar();financiero.pausar();
    try{await api(path,{method:'POST',body});setModal('');toast.success(mensaje);await Promise.all([loadDetail(),loadBase()]);}
    catch(e){const m=mensajeError(e);setError(m);toast.error(m);}
    finally{setSaving(false);base.reanudar();financiero.reanudar();}
  };
  const contract=contracts?.find(c=>c.id===selected);if(!contracts&&!error)return <Loading/>;
  const esInquilino=contract?.inquilinoId===perfil.id,cuotasPendientes=detail?.cuotas.filter(x=>x.estado==='PENDIENTE').length??0,pagosRevision=detail?.pagos.filter(x=>x.estado==='PENDIENTE_APROBACION').length??0;
  return <div className="space-y-7"><PageHeader eyebrow="Control financiero" title={esInquilino?'Mis pagos y cuotas':'Finanzas'} description="Consulte garantías, cuotas, pagos y cargos asociados a cada contrato."/>
    {error&&<ErrorBox error={error} retry={()=>{loadBase();loadDetail();}}/>}<Card title="Seleccione un contrato" subtitle="La información financiera se presenta por contrato"><select className="field max-w-2xl" value={selected} onChange={e=>{setDetail(null);setSelected(e.target.value);}}><option value="">Seleccione contrato</option>{contracts?.map((c,index)=><option key={c.id} value={c.id}>Contrato {index+1} · {c.estado}</option>)}</select></Card>
    {selected&&!detail&&!error&&<Loading/>}{detail&&<><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4"><MetricCard label="Canon mensual" value={moneda(contract.canonMensual)} icon={BadgeDollarSign}/><MetricCard label="Garantía acordada" value={moneda(contract.montoGarantia)} icon={ShieldCheck}/><MetricCard label="Cuotas pendientes" value={cuotasPendientes} icon={CalendarDays}/><MetricCard label="Pagos en revisión" value={pagosRevision} icon={WalletCards}/></div>
      <Card title="Calendario de vencimientos" subtitle={esInquilino?'Sus cuotas, pagos y mora confirmada por Finanzas.':'Vencimientos y estado financiero del contrato.'}><DueCalendar cuotas={detail.cuotas} pagos={detail.pagos} moras={detail.moras} esInquilino={esInquilino} onPay={cuota=>{setTarget(cuota);setModal('payment');}}/></Card>
      <div className="grid xl:grid-cols-[.72fr_1.28fr] gap-5"><Card title="Garantía" subtitle="Estado del depósito asociado" action={!detail.garantia&&esInquilino?<button className="btn btn-primary" onClick={()=>setModal('guarantee')}><Plus size={16}/>Registrar</button>:null}>{!detail.garantia?<Empty>Garantía no registrada.</Empty>:<div className="rounded-xl border border-slate-200 p-5 bg-slate-50"><p className="text-sm text-slate-500">Importe registrado</p><p className="text-3xl font-extrabold text-slate-900 mt-1">{moneda(detail.garantia.importe)}</p><div className="flex items-center justify-between gap-3 mt-4"><span className="text-sm text-slate-500">{detail.garantia.medio}</span><StatusBadge>{detail.garantia.confirmadoEn?'CONFIRMADA':'PENDIENTE'}</StatusBadge></div>{!detail.garantia.confirmadoEn&&contract.arrendadorId===perfil.id&&<button disabled={saving} className="btn btn-primary w-full mt-4" onClick={()=>post(`contratos/${selected}/garantia/confirmar`,undefined,'Garantía confirmada.')}>Confirmar garantía</button>}</div>}</Card>
      <Card title="Cuotas" subtitle="Detalle de períodos, descuentos y estado" action={contract.arrendadorId===perfil.id?<button className="btn btn-primary" onClick={()=>setModal('quota')}><Plus size={16}/>Generar cuota</button>:null}>{!detail.cuotas.length?<Empty>No hay cuotas generadas.</Empty>:<div className="table-wrap"><table><thead><tr><th>Período</th><th>Base</th><th>Descuento</th><th>Estado</th><th></th></tr></thead><tbody>{detail.cuotas.map(q=><tr key={q.id}><td><b className="text-slate-800">{q.periodo}</b></td><td>{moneda(q.canonBase)}</td><td className="text-emerald-700 font-semibold">{moneda(q.descuento)}</td><td><StatusBadge>{q.estado}</StatusBadge></td><td>{q.estado==='PENDIENTE'&&esInquilino&&<button className="btn btn-primary" onClick={()=>{setTarget(q);setModal('payment');}}>Presentar pago</button>}</td></tr>)}</tbody></table></div>}</Card></div>
      <Card title="Pagos" subtitle="Movimientos presentados para este contrato" action={<button className="icon-button" aria-label="Actualizar pagos" onClick={loadDetail}><RefreshCw size={17}/></button>}>{!detail.pagos.length?<Empty>No hay pagos registrados.</Empty>:<div className="table-wrap"><table><thead><tr><th>Importe</th><th>Medio</th><th>Estado</th><th>Revisión</th></tr></thead><tbody>{detail.pagos.map(p=><tr key={p.id}><td className="font-extrabold text-slate-800">{moneda(p.importe)}</td><td className="text-slate-600">{p.medio}</td><td><StatusBadge>{p.estado}</StatusBadge></td><td>{p.estado==='PENDIENTE_APROBACION'&&contract.arrendadorId===perfil.id&&<div className="flex gap-2"><button disabled={saving} className="btn btn-primary" onClick={()=>post(`pagos/${p.id}/aprobar`,undefined,'Pago aprobado.')}>Aprobar</button><button disabled={saving} className="btn btn-danger" onClick={()=>solicitarConfirmacion({titulo:'Rechazar pago',descripcion:'¿Desea rechazar este pago?',etiqueta:'Rechazar pago',peligro:true},()=>post(`pagos/${p.id}/rechazar`,{observacion:'Rechazado desde el panel'},'Pago rechazado.'))}>Rechazar</button></div>}</td></tr>)}</tbody></table></div>}</Card>
      <Card title="Cargos" subtitle="Cargos asociados y su estado de revisión">{!detail.cargos.length?<Empty>No hay cargos registrados.</Empty>:<div className="table-wrap"><table><thead><tr><th>Descripción</th><th>Importe</th><th>Estado</th></tr></thead><tbody>{detail.cargos.map(c=><tr key={c.id}><td className="text-slate-700">{c.descripcion}</td><td className="font-bold text-slate-800">{moneda(c.importe)}</td><td><StatusBadge>{c.estado}</StatusBadge></td></tr>)}</tbody></table></div>}</Card></>}
    {modal==='quota'&&<Modal title="Generar cuota" close={()=>!saving&&setModal('')}><form onSubmit={e=>{e.preventDefault();post(`contratos/${selected}/cuotas`,{periodo:new FormData(e.currentTarget).get('periodo')},'Cuota generada.');}} className="space-y-4"><Field label="Período contractual"><input className="field" name="periodo" type="month" required/></Field><div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={()=>setModal('')}>Cancelar</button><button disabled={saving} className="btn btn-primary">{saving?'Generando…':'Generar cuota'}</button></div></form></Modal>}
    {modal==='guarantee'&&<Modal title="Registrar garantía" close={()=>!saving&&setModal('')}><MoneyForm disabled={saving} submit={body=>post(`contratos/${selected}/garantia`,body,'Garantía registrada.')} label="Registrar garantía" close={()=>setModal('')}/></Modal>}
    {modal==='payment'&&<Modal title={`Presentar pago · ${target?.periodo}`} close={()=>!saving&&setModal('')}><MoneyForm disabled={saving} submit={body=>post(`cuotas/${target.id}/pagos`,body,'Pago presentado para revisión.')} label="Presentar pago" close={()=>setModal('')}/></Modal>}</div>;
}
function MoneyForm({submit,label,disabled,close}){return <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);submit({importe:f.get('importe'),medio:f.get('medio'),referencia:f.get('referencia')||undefined});}} className="space-y-4"><Field label="Importe USD"><input className="field" name="importe" required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" placeholder="0.00"/></Field><Field label="Medio"><select className="field" name="medio"><option>EFECTIVO</option><option>TRANSFERENCIA</option></select></Field><Field label="Referencia opcional"><input className="field" name="referencia" maxLength="100" placeholder="Número de comprobante"/></Field><div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={close}>Cancelar</button><button disabled={disabled} className="btn btn-primary">{disabled?'Procesando…':label}</button></div></form>;}
