'use client';
import { useEffect, useMemo, useState } from 'react';
import { Building2, CircleDollarSign, FileKey2, Home, LogOut, Menu, UserRound, X } from 'lucide-react';
import { api, mensajeError } from '@/lib/api-client.js';
import { experiencia, seccionesPorPerfil } from '@/lib/roles.js';
import Overview from './Overview.jsx';
import Profile from './Profile.jsx';
import Properties from './Properties.jsx';
import Leases from './Leases.jsx';
import Finance from './Finance.jsx';
import { ErrorBox, Loading } from './ui.jsx';
import { ToastProvider } from './ToastProvider.jsx';
import { ConfirmDialogProvider } from './ConfirmDialog.jsx';
import Onboarding from './Onboarding.jsx';

const definiciones={inicio:['Inicio',Home],perfil:['Mi perfil',UserRound],propiedades:['Propiedades',Building2],arrendamientos:['Arrendamientos',FileKey2],finanzas:['Finanzas',CircleDollarSign]};
export default function Dashboard({user}){
  const[perfil,setPerfil]=useState(null),[error,setError]=useState(null),[active,setActive]=useState('inicio'),[open,setOpen]=useState(false);
  const cargar=()=>{setError(null);api('usuarios/me').then(setPerfil).catch(setError);};
  useEffect(cargar,[]);
  const rol=perfil?experiencia(perfil):null,ids=useMemo(()=>perfil?seccionesPorPerfil(perfil):[],[perfil]);
  const items=ids.map(id=>[id,id==='arrendamientos'&&rol==='ARRENDATARIO'?'Mis arrendamientos':id==='finanzas'&&rol==='ARRENDATARIO'?'Mis finanzas':definiciones[id][0],definiciones[id][1]]);
  useEffect(()=>{if(perfil&&!ids.includes(active))setActive('inicio');},[perfil,ids,active]);
  if(!perfil&&!error)return <div className="min-h-screen bg-slate-50"><Loading/></div>;
  if(!perfil&&error?.status===403&&error?.codigo==='CAPACIDADES_INSUFICIENTES')return <Onboarding/>;
  if(!perfil)return <main className="max-w-xl mx-auto p-8"><ErrorBox error={error?.status===401?'Su sesión ha expirado. Inicie sesión nuevamente.':mensajeError(error)} retry={error?.status===401?undefined:cargar}/>{error?.status===401&&<a href="/auth/login?returnTo=%2F&prompt=login" className="btn btn-primary mt-4">Iniciar sesión</a>}</main>;
  const section={inicio:<Overview go={setActive} perfil={perfil}/>,perfil:<Profile initial={perfil} onChange={setPerfil}/>,propiedades:<Properties/>,arrendamientos:<Leases perfil={perfil}/>,finanzas:<Finance perfil={perfil}/>}[active];
  const avatar=user.picture?<img className="w-10 h-10 rounded-full object-cover ring-2 ring-white shadow-sm" src={user.picture} alt=""/>:<div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 grid place-items-center font-extrabold">{(user.name||'R')[0].toUpperCase()}</div>;
  return <ToastProvider><ConfirmDialogProvider><div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
    <aside className={`${open?'translate-x-0':'-translate-x-full'} lg:translate-x-0 fixed lg:sticky inset-y-0 left-0 z-40 w-[272px] h-screen bg-[#172027] text-white transition-transform duration-200 flex flex-col`}>
      <div className="h-20 flex items-center justify-between px-6 border-b border-white/10"><div className="flex gap-3 items-center"><span className="grid place-items-center w-10 h-10 rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-950/20"><Building2 size={22}/></span><div><p className="font-black text-xl tracking-tight">Rentify</p><p className="text-[.67rem] uppercase tracking-[.15em] text-slate-400">Property management</p></div></div><button className="lg:hidden text-slate-400" aria-label="Cerrar menú" onClick={()=>setOpen(false)}><X/></button></div>
      <nav className="sidebar-scroll flex-1 overflow-y-auto px-4 py-6 space-y-1.5" aria-label="Navegación principal"><p className="px-3 mb-3 text-[.66rem] font-bold uppercase tracking-[.15em] text-slate-500">Menú principal</p>{items.map(([id,label,Icon])=><button key={id} onClick={()=>{setActive(id);setOpen(false);}} aria-current={active===id?'page':undefined} className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-left text-sm font-semibold transition ${active===id?'bg-[#047857] text-white shadow-lg shadow-black/10':'text-slate-300 hover:bg-white/5 hover:text-white'}`}><Icon size={19}/><span>{label}</span></button>)}</nav>
      <div className="m-4 p-4 rounded-xl border border-white/10 bg-white/[.035]"><p className="text-xs text-slate-400">Sesión activa como</p><p className="font-bold text-sm mt-1 text-white">{rol==='ARRENDADOR'?'Arrendador':'Arrendatario'}</p></div>
    </aside>
    {open&&<button aria-label="Cerrar menú" className="fixed inset-0 bg-slate-950/45 z-30 lg:hidden" onClick={()=>setOpen(false)}/>}
    <main className="min-w-0"><header className="h-20 border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 lg:px-8 bg-white/95 sticky top-0 z-20 backdrop-blur"><div className="flex items-center gap-3"><button className="icon-button lg:hidden" aria-label="Abrir menú" onClick={()=>setOpen(true)}><Menu size={20}/></button><div><p className="text-xs text-slate-400">Panel de gestión</p><p className="font-extrabold text-slate-800">{items.find(x=>x[0]===active)?.[1]}</p></div></div><div className="flex items-center gap-3 sm:gap-4">{avatar}<div className="hidden sm:block text-right"><p className="text-sm font-bold text-slate-800 max-w-48 truncate">{user.name||'Usuario Rentify'}</p><p className="text-xs text-slate-500 max-w-48 truncate">{user.email}</p></div><a href="/auth/logout" className="icon-button" aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18}/></a></div></header><div className="p-4 sm:p-6 lg:p-8 max-w-[1480px] mx-auto">{section}</div></main>
  </div></ConfirmDialogProvider></ToastProvider>;
}
