'use client';
import { useState } from 'react';
import { BadgeCheck,KeyRound,Save,UserRound } from 'lucide-react';
import { api,mensajeError } from '@/lib/api-client.js';
import { Card,CopyValue,ErrorBox,Field,PageHeader } from './ui.jsx';
import { useToast } from './ToastProvider.jsx';
export default function Profile({initial,onChange}){
  const[data,setData]=useState(initial),[error,setError]=useState(''),[saving,setSaving]=useState(false),toast=useToast();
  const submit=async event=>{event.preventDefault();if(saving)return;setSaving(true);setError('');const form=new FormData(event.currentTarget);try{const actualizado=await api('usuarios/me',{method:'PATCH',body:{nombre:form.get('nombre'),apellido:form.get('apellido'),celular:form.get('celular')}});setData(actualizado);onChange?.(actualizado);toast.success('Perfil guardado correctamente.');}catch(error){const mensaje=mensajeError(error);setError(mensaje);toast.error(mensaje);}finally{setSaving(false);}};
  return <div className="space-y-7"><PageHeader eyebrow="Cuenta" title="Mi perfil" description="Mantenga actualizada su información personal y de contacto."/>
    {error&&<ErrorBox error={error}/>}<div className="grid lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,.7fr)] gap-5">
      <Card title="Datos personales" subtitle="Esta información se utiliza en su experiencia de Rentify"><form onSubmit={submit} className="grid md:grid-cols-2 gap-5"><Field label="Nombre"><input className="field" name="nombre" required maxLength="100" autoComplete="given-name" defaultValue={data.nombre||''}/></Field><Field label="Apellido"><input className="field" name="apellido" required maxLength="100" autoComplete="family-name" defaultValue={data.apellido||''}/></Field><Field label="Celular" hint="Ingrese exactamente 10 dígitos."><input className="field" name="celular" required minLength="10" maxLength="10" inputMode="numeric" autoComplete="tel" pattern="[0-9]{10}" title="Ingrese exactamente 10 dígitos" defaultValue={data.celular||''}/></Field><div className="md:col-span-2 flex justify-end pt-2"><button disabled={saving} className="btn btn-primary"><Save size={17}/>{saving?'Guardando…':'Guardar cambios'}</button></div></form></Card>
      <div className="space-y-5"><Card title="Estado de la cuenta"><div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4"><span className="metric-icon"><BadgeCheck size={20}/></span><div><p className="font-bold text-slate-800">Identidad verificada</p><p className="text-xs text-slate-500 mt-1">Sesión protegida por Auth0</p></div></div><div className="flex items-center gap-3 mt-4 text-sm"><UserRound className="text-slate-400" size={18}/><span className="text-slate-500">Capacidades</span><span className="ml-auto font-bold text-slate-700">{data.capacidades?.join(', ')}</span></div></Card>
      <Card title="Identificador interno" subtitle="Úselo solo cuando soporte se lo solicite."><CopyValue value={data.id} onCopy={()=>toast.success('Identificador copiado.')}/><p className="flex items-start gap-2 text-xs text-slate-400 mt-3"><KeyRound size={14} className="shrink-0"/>Este dato no sustituye sus credenciales de acceso.</p></Card></div>
    </div></div>;
}
