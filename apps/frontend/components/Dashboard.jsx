'use client';
import { useEffect, useMemo, useState } from 'react';
import { Building2, CircleDollarSign, FileKey2, Home, LogOut, Menu, UserRound } from 'lucide-react';
import { api, mensajeError } from '@/lib/api-client.js';
import { experiencia, seccionesPorPerfil } from '@/lib/roles.js';
import Overview from './Overview.jsx';
import Profile from './Profile.jsx';
import Properties from './Properties.jsx';
import Leases from './Leases.jsx';
import Finance from './Finance.jsx';
import { ErrorBox, Loading } from './ui.jsx';
import { ToastProvider } from './ToastProvider.jsx';

const definiciones = {
  inicio: ['Inicio', Home], perfil: ['Mi perfil', UserRound], propiedades: ['Propiedades', Building2],
  arrendamientos: ['Arrendamientos', FileKey2], finanzas: ['Finanzas', CircleDollarSign]
};

export default function Dashboard({ user }) {
  const [perfil, setPerfil] = useState(null), [error, setError] = useState(''), [active, setActive] = useState('inicio'), [open, setOpen] = useState(false);
  const cargar = () => { setError(''); api('usuarios/me').then(setPerfil).catch(e => setError(mensajeError(e))); };
  useEffect(cargar, []);
  const rol = perfil ? experiencia(perfil) : null;
  const ids = useMemo(() => perfil ? seccionesPorPerfil(perfil) : [], [perfil]);
  const items = ids.map(id => [id, id === 'arrendamientos' && rol === 'ARRENDATARIO' ? 'Mis invitaciones y contratos' : id === 'finanzas' && rol === 'ARRENDATARIO' ? 'Mis pagos y cuotas' : definiciones[id][0], definiciones[id][1]]);
  useEffect(() => { if (perfil && !ids.includes(active)) setActive('inicio'); }, [perfil, ids, active]);
  if (!perfil && !error) return <Loading/>;
  if (!perfil) return <main className="max-w-xl mx-auto p-8"><ErrorBox error={error} retry={cargar}/></main>;
  const section = { inicio:<Overview go={setActive} perfil={perfil}/>, perfil:<Profile initial={perfil} onChange={setPerfil}/>, propiedades:<Properties/>, arrendamientos:<Leases perfil={perfil}/>, finanzas:<Finance perfil={perfil}/> }[active];
  return <ToastProvider><div className="min-h-screen bg-[#090d0c] lg:grid lg:grid-cols-[260px_1fr]">
    <aside className={`${open?'block':'hidden'} lg:block fixed lg:sticky inset-y-0 left-0 z-40 w-[260px] border-r border-[#25332e] bg-[#0c1210] p-5`}><div className="flex gap-3 items-center text-emerald-400 font-black text-xl px-2 mb-9"><Building2/> RENTIFY</div><nav className="space-y-1" aria-label="Navegación principal">{items.map(([id,label,Icon])=><button key={id} onClick={()=>{setActive(id);setOpen(false)}} aria-current={active===id?'page':undefined} className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left font-bold ${active===id?'bg-emerald-400 text-[#06120d]':'text-slate-400 hover:bg-[#17211e] hover:text-white'}`}><Icon size={19}/>{label}</button>)}</nav><div className="absolute bottom-5 left-5 right-5 border-t border-[#25332e] pt-5"><div className="flex items-center gap-3 mb-4">{user.picture?<img className="w-9 h-9 rounded-full bg-slate-800" src={user.picture} alt=""/>:<div className="w-9 h-9 rounded-full bg-emerald-400 text-[#06120d] grid place-items-center font-black">R</div>}<div className="min-w-0"><p className="text-sm font-bold truncate">{user.name||'Usuario Rentify'}</p><p className="text-xs text-slate-500 truncate">{user.email}</p><span className="text-[.65rem] text-emerald-300">{rol}</span></div></div><a href="/auth/logout" className="btn btn-secondary w-full"><LogOut size={16}/>Cerrar sesión</a></div></aside>
    {open&&<button aria-label="Cerrar menú" className="fixed inset-0 bg-black/60 z-30 lg:hidden" onClick={()=>setOpen(false)}/>}<main className="min-w-0"><header className="h-16 border-b border-[#25332e] flex items-center justify-between px-5 lg:px-8 bg-[#0b100f]/90 sticky top-0 z-20 backdrop-blur"><button aria-label="Abrir menú" className="lg:hidden" onClick={()=>setOpen(true)}><Menu/></button><p className="font-black">{items.find(x=>x[0]===active)?.[1]}</p><span className="status">{rol}</span></header><div className="p-4 lg:p-8 max-w-[1500px] mx-auto">{section}</div></main>
  </div></ToastProvider>;
}
