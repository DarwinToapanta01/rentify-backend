'use client';
import { useState } from 'react';
import { Building2,KeyRound } from 'lucide-react';
import { api } from '@/lib/api-client.js';
import { mensajeOnboarding,opcionesOnboarding } from '@/lib/onboarding.js';

export default function Onboarding() {
  const [elegido,setElegido]=useState(''),[reservado,setReservado]=useState(''),[cargando,setCargando]=useState(false),[completo,setCompleto]=useState(false),[error,setError]=useState(null);
  const registrar=async()=>{
    const rol=reservado||elegido;
    if(!opcionesOnboarding[rol]||cargando)return;
    setReservado(rol);setCargando(true);setError(null);
    try{
      const resultado=await api('usuarios/onboarding',{method:'POST',body:{rol}});
      if(resultado?.estado!=='CONFIRMADO'||resultado?.rol!==rol)throw new Error('RESULTADO_NO_CONFIRMADO');
      setCompleto(true);
    }catch(e){setError(e);}finally{setCargando(false);}
  };
  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:py-16"><div className="mx-auto max-w-3xl"><div className="flex items-center gap-3 mb-8"><span className="grid place-items-center w-11 h-11 rounded-xl bg-emerald-700 text-white"><Building2 size={22}/></span><span className="font-black text-2xl text-slate-800">Rentify</span></div><section className="panel p-6 sm:p-10"><p className="text-sm font-bold text-emerald-700">Bienvenido a Rentify</p><h1 className="page-title mt-2">¿Cómo utilizará Rentify?</h1><p className="page-subtitle">Elija la opción que corresponde a su actividad. La selección inicial queda asociada a su cuenta.</p>
    {completo?<div className="mt-8 notice" role="status"><h2 className="font-bold">Registro confirmado</h2><p className="mt-2 text-sm">Para actualizar los permisos de su sesión, vuelva a iniciar sesión con Auth0.</p><a className="btn btn-primary mt-4" href="/auth/login?returnTo=%2F&prompt=login">Actualizar sesión e iniciar sesión</a></div>:<><div className="grid sm:grid-cols-2 gap-4 mt-8" role="radiogroup" aria-label="Uso de Rentify">{Object.entries(opcionesOnboarding).map(([rol,opcion])=><label key={rol} className={`block rounded-xl border p-5 cursor-pointer ${elegido===rol?'border-emerald-600 bg-emerald-50':'border-slate-200 bg-white'} ${reservado&&reservado!==rol?'opacity-50 cursor-not-allowed':''}`}><input className="accent-emerald-700" type="radio" name="rol" value={rol} checked={elegido===rol} disabled={cargando||Boolean(reservado&&reservado!==rol)} onChange={()=>setElegido(rol)}/><span className="block font-extrabold text-slate-800 mt-3">{opcion.titulo}</span><span className="block text-sm text-slate-500 mt-2">{opcion.descripcion}</span></label>)}</div>{elegido&&<p className="text-sm text-slate-600 mt-5">Confirme su elección: <b>{opcionesOnboarding[elegido].titulo}</b>.</p>}{reservado&&<p className="text-sm text-slate-600 mt-3">Si hubo un fallo de conexión, reintente esta misma selección: el servidor puede haberla reservado.</p>}{error&&<div className="error mt-5" role="alert">{mensajeOnboarding(error)}{error.status===401&&<a className="underline ml-2" href="/auth/login?returnTo=%2F&prompt=login">Iniciar sesión</a>}</div>}<button type="button" className="btn btn-primary mt-6" disabled={!elegido||cargando||error?.status===409||error?.status===401||error?.status===403} onClick={registrar}>{cargando?'Registrando…':reservado?'Reintentar selección':'Confirmar selección'}</button></>}
    <p className="flex gap-2 items-center text-xs text-slate-400 mt-7"><KeyRound size={15}/>Su cuenta está protegida por Auth0.</p></section></div></main>;
}
