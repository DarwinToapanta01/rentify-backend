'use client';
import { useEffect, useState } from 'react';
import { api, mensajeError } from '@/lib/api-client.js';
import { experiencia } from '@/lib/roles.js';
import { Card, ErrorBox, Loading } from './ui.jsx';
import { ArrowRight, Building2, CalendarCheck2, FileKey2, Home, MailCheck, Receipt, WalletCards } from 'lucide-react';

const suma = resultados => resultados.reduce((total, valor) => total + (Array.isArray(valor) ? valor.length : 0), 0);

export default function Overview({ go, perfil }) {
  const [state, setState] = useState({ loading: true, error: '' });
  const rol = experiencia(perfil);
  const load = async () => {
    setState({ loading: true, error: '' });
    try {
      const [invitaciones, contratos] = await Promise.all([api('invitaciones'), api('contratos')]);
      if (rol === 'ARRENDADOR') {
        const propiedades = await api('propiedades');
        const unidades = await Promise.all(propiedades.map(p => api(`propiedades/${p.id}/unidades`)));
        setState({ loading:false, invitaciones, contratos, propiedades, unidades:suma(unidades), error:'' });
      } else {
        const financieros = await Promise.all(contratos.map(async contrato => {
          const [cuotas, pagos] = await Promise.all([api(`contratos/${contrato.id}/cuotas`), api(`contratos/${contrato.id}/pagos`)]);
          return { cuotas, pagos };
        }));
        setState({ loading:false, invitaciones, contratos, cuotas:suma(financieros.map(x=>x.cuotas)), pagos:suma(financieros.map(x=>x.pagos)), error:'' });
      }
    } catch (error) { setState({ loading:false, error:mensajeError(error) }); }
  };
  useEffect(() => { load(); }, [rol]);
  if (state.loading) return <Loading/>;
  if (state.error) return <ErrorBox error={state.error} retry={load}/>;
  const metrics = rol === 'ARRENDADOR'
    ? [[state.propiedades.length,'Propiedades',Building2],[state.unidades,'Unidades',Home],[state.contratos.length,'Contratos',FileKey2],[state.invitaciones.length,'Invitaciones',MailCheck]]
    : [[state.invitaciones.length,'Invitaciones recibidas',MailCheck],[state.contratos.length,'Contratos',CalendarCheck2],[state.cuotas,'Cuotas',Receipt],[state.pagos,'Pagos',WalletCards]];
  const actions = rol === 'ARRENDADOR'
    ? [['Administrar propiedades','propiedades'],['Crear invitación','arrendamientos'],['Revisar finanzas','finanzas']]
    : [['Revisar invitaciones','arrendamientos'],['Consultar contratos','arrendamientos'],['Ver cuotas y pagos','finanzas']];
  return <div className="space-y-6"><div><h1 className="text-3xl lg:text-4xl font-black">Inicio</h1><p className="text-slate-400 mt-2">{rol === 'ARRENDADOR' ? 'Resumen de su cartera de alquileres.' : 'Resumen de sus alquileres y pagos.'}</p></div><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{metrics.map(([value,label,Icon])=><Card key={label} title={label}><div className="flex items-end justify-between"><strong className="text-4xl">{value}</strong><Icon className="text-emerald-400" size={30}/></div></Card>)}</div><Card title="Acciones rápidas"><div className="grid md:grid-cols-3 gap-3">{actions.map(([label,id])=><button key={label} onClick={()=>go(id)} className="text-left bg-[#0d1512] border border-[#293832] rounded-xl p-4 hover:border-emerald-500"><p className="font-bold">{label}</p><ArrowRight className="mt-4 text-emerald-400" size={18}/></button>)}</div></Card></div>;
}
