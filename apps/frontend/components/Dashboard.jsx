'use client';
import { useState } from 'react';
import { Building2, CircleDollarSign, FileKey2, LayoutDashboard, LogOut, Menu, UserRound, BellRing } from 'lucide-react';
import Overview from './Overview.jsx';
import Profile from './Profile.jsx';
import Properties from './Properties.jsx';
import Leases from './Leases.jsx';
import Finance from './Finance.jsx';
import Notifications from './Notifications.jsx';

const items=[['resumen','Resumen',LayoutDashboard],['perfil','Perfil',UserRound],['propiedades','Propiedades',Building2],['arrendamientos','Arrendamientos',FileKey2],['finanzas','Finanzas',CircleDollarSign],['notificaciones','Notificaciones',BellRing]];
export default function Dashboard({user}){
 const [active,setActive]=useState('resumen'),[open,setOpen]=useState(false);
 const section={resumen:<Overview go={setActive}/>,perfil:<Profile/>,propiedades:<Properties/>,arrendamientos:<Leases/>,finanzas:<Finance/>,notificaciones:<Notifications/>}[active];
 return <div className="min-h-screen bg-[#090d0c] lg:grid lg:grid-cols-[260px_1fr]">
  <aside className={`${open?'block':'hidden'} lg:block fixed lg:sticky inset-y-0 left-0 z-40 w-[260px] border-r border-[#25332e] bg-[#0c1210] p-5`}><div className="flex gap-3 items-center text-emerald-400 font-black text-xl px-2 mb-9"><Building2/> RENTIFY</div><nav className="space-y-1">{items.map(([id,label,Icon])=><button key={id} onClick={()=>{setActive(id);setOpen(false)}} className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left font-bold ${active===id?'bg-emerald-400 text-[#06120d]':'text-slate-400 hover:bg-[#17211e] hover:text-white'}`}><Icon size={19}/>{label}</button>)}</nav><div className="absolute bottom-5 left-5 right-5 border-t border-[#25332e] pt-5"><div className="flex items-center gap-3 mb-4">{user.picture?<img className="w-9 h-9 rounded-full bg-slate-800" src={user.picture} alt=""/>:<div className="w-9 h-9 rounded-full bg-emerald-400 text-[#06120d] grid place-items-center font-black">R</div>}<div className="min-w-0"><p className="text-sm font-bold truncate">{user.name||'Usuario Rentify'}</p><p className="text-xs text-slate-500 truncate">{user.email}</p></div></div><a href="/auth/logout" className="btn btn-secondary w-full"><LogOut size={16}/>Cerrar sesión</a></div></aside>
  {open&&<button aria-label="Cerrar menú" className="fixed inset-0 bg-black/60 z-30 lg:hidden" onClick={()=>setOpen(false)}/>}
  <main className="min-w-0"><header className="h-16 border-b border-[#25332e] flex items-center justify-between px-5 lg:px-8 bg-[#0b100f]/90 sticky top-0 z-20 backdrop-blur"><button className="lg:hidden" onClick={()=>setOpen(true)}><Menu/></button><div><p className="text-xs text-slate-500 uppercase tracking-widest">Unidad 2 · Microservicios</p><p className="font-black">{items.find(x=>x[0]===active)?.[1]}</p></div><span className="status">SESIÓN AUTH0</span></header><div className="p-4 lg:p-8 max-w-[1500px] mx-auto">{section}</div></main>
 </div>;
}
