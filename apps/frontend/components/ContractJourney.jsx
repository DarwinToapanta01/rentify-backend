import { CalendarDays, Check, Circle, Clock3, FileText, ShieldCheck, WalletCards } from 'lucide-react';
import { construirSeguimiento } from '@/lib/contract-view.js';
import { fechaCorta, moneda } from '@/lib/format.js';
import { StatusBadge } from './ui.jsx';

const iconos = { garantia:ShieldCheck, finanzas:WalletCards, contrato:FileText };

export default function ContractJourney({ contrato, invitacion, garantia, cuotas, pagos, actions }) {
  const pasos = construirSeguimiento({ contrato, invitacion, garantia, cuotas, pagos });
  return <div className="space-y-6">
    <section className="rounded-2xl bg-[#172027] text-white p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-[.14em] text-emerald-300">Detalle contractual</p><h3 className="text-2xl font-black mt-2">{fechaCorta(contrato.inicio)} — {fechaCorta(contrato.fin)}</h3><p className="text-sm text-slate-300 mt-2">Canon {moneda(contrato.canonMensual)} · Garantía {moneda(contrato.montoGarantia)} · Vence el día {contrato.diaVencimiento}</p></div>
        <StatusBadge>{contrato.estado}</StatusBadge>
      </div>
      {actions&&<div className="flex flex-wrap gap-2 mt-5 pt-5 border-t border-white/10">{actions}</div>}
    </section>

    <ol className="contract-timeline" aria-label="Seguimiento del contrato">
      {pasos.map((paso, index) => {
        const Icon = iconos[paso.id] || (paso.estado === 'completado' ? Check : paso.estado === 'actual' ? Clock3 : Circle);
        return <li key={paso.id} className={`contract-step contract-step-${paso.estado}`}>
          <div className="contract-step-marker" aria-hidden="true"><Icon size={17}/></div>
          <div className="min-w-0 flex-1 pb-6">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Paso {index+1}</p><h4 className="font-extrabold text-slate-800 mt-1">{paso.titulo}</h4></div><span className="text-xs font-bold text-slate-500">{paso.fecha?fechaCorta(paso.fecha):paso.estado==='actual'?'En curso':'—'}</span></div>
            <p className="text-sm text-slate-500 mt-2">{paso.detalle}</p>
          </div>
        </li>;
      })}
    </ol>

    <div className="grid sm:grid-cols-3 gap-3">
      <div className="rounded-xl border border-slate-200 p-4"><CalendarDays size={18} className="text-emerald-700"/><p className="text-xs text-slate-500 mt-3">Cuotas registradas</p><p className="text-xl font-black text-slate-800">{cuotas.length}</p></div>
      <div className="rounded-xl border border-slate-200 p-4"><WalletCards size={18} className="text-emerald-700"/><p className="text-xs text-slate-500 mt-3">Pagos aprobados</p><p className="text-xl font-black text-slate-800">{pagos.filter(p=>p.estado==='APROBADO').length}</p></div>
      <div className="rounded-xl border border-slate-200 p-4"><ShieldCheck size={18} className="text-emerald-700"/><p className="text-xs text-slate-500 mt-3">Garantía</p><p className="text-sm font-black text-slate-800 mt-1">{garantia?.confirmadoEn?'Confirmada':garantia?'Pendiente':'No registrada'}</p></div>
    </div>
  </div>;
}
