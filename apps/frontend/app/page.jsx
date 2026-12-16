import { auth0 } from '@/lib/auth0.js';
import Dashboard from '@/components/Dashboard.jsx';
import { Building2, ShieldCheck } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const session = await auth0.getSession();
  if (!session) return <main className="min-h-screen grid lg:grid-cols-2">
    <section className="p-8 lg:p-16 flex flex-col justify-between bg-[#0c1210]">
      <div className="flex items-center gap-3 text-emerald-400 font-black text-xl"><Building2/> RENTIFY</div>
      <div className="max-w-xl py-20"><p className="text-emerald-400 font-bold tracking-widest text-sm">ARQUITECTURA DISTRIBUIDA</p><h1 className="text-5xl lg:text-7xl font-black leading-[1.02] mt-4">Alquileres claros.<br/><span className="text-emerald-400">Operación confiable.</span></h1><p className="text-slate-400 text-lg mt-7 leading-relaxed">Administre propiedades, contratos, cuotas y pagos desde una interfaz conectada exclusivamente al API Gateway de Rentify.</p><a className="btn btn-primary mt-9 text-lg" href="/auth/login?returnTo=/">Iniciar sesión con Auth0</a></div>
      <p className="text-slate-500 text-sm flex gap-2"><ShieldCheck size={18}/> Autenticación OAuth2/OIDC. Rentify no almacena contraseñas.</p>
    </section>
    <section className="hidden lg:grid place-items-center bg-[radial-gradient(circle_at_center,#123d2f_0,#09100e_60%)]"><div className="panel p-10 w-[68%] rotate-[-2deg]"><div className="h-2 w-20 bg-emerald-400 rounded-full mb-8"/><p className="text-slate-400">Estado de plataforma</p><p className="text-3xl font-black mt-2">Cinco dominios.<br/>Una sola experiencia.</p><div className="grid grid-cols-2 gap-3 mt-8">{['Usuarios','Propiedades','Arrendamientos','Finanzas'].map(x=><div key={x} className="bg-[#0e1714] border border-[#294037] rounded-xl p-4"><span className="status">OPERATIVO</span><p className="mt-3 font-bold">{x}</p></div>)}</div></div></section>
  </main>;
  return <Dashboard user={{ name: session.user.name, email: session.user.email, picture: session.user.picture }} />;
}
