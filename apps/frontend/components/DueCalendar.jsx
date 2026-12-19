import { CalendarDays, CircleDollarSign, Clock3 } from 'lucide-react';
import { agruparCuotasPorMes, estadoCalendario } from '@/lib/contract-view.js';
import { moneda } from '@/lib/format.js';
import { Empty, StatusBadge } from './ui.jsx';

const nombreMes = valor => new Intl.DateTimeFormat('es-EC', { month:'long', year:'numeric', timeZone:'UTC' }).format(new Date(`${valor}-01T00:00:00Z`));
const diaMes = valor => new Intl.DateTimeFormat('es-EC', { day:'2-digit', weekday:'short', timeZone:'UTC' }).format(new Date(valor));

export default function DueCalendar({ cuotas, pagos, moras, esInquilino, onPay }) {
  if (!cuotas.length) return <Empty>No hay vencimientos generados para este contrato.</Empty>;
  return <div className="space-y-5">
    {agruparCuotasPorMes(cuotas).map(([mes, items]) => <section key={mes}>
      <h3 className="flex items-center gap-2 text-sm font-extrabold capitalize text-slate-700 mb-3"><CalendarDays size={17} className="text-emerald-700"/>{nombreMes(mes)}</h3>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {items.map(cuota => {
          const mora=moras[cuota.id],estado=estadoCalendario(cuota,mora),pago=pagos.find(p=>p.cuotaId===cuota.id&&p.estado==='APROBADO');
          return <article key={cuota.id} className={`due-card due-card-${estado.toLowerCase()}`}>
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Vencimiento</p><p className="font-black text-slate-800 mt-1 capitalize">{diaMes(cuota.venceEn)}</p></div><StatusBadge>{estado}</StatusBadge></div>
            <dl className="grid grid-cols-2 gap-3 mt-4 text-sm"><div><dt className="text-xs text-slate-400">Canon</dt><dd className="font-bold text-slate-700 mt-1">{moneda(cuota.canonBase)}</dd></div><div><dt className="text-xs text-slate-400">Descuento</dt><dd className="font-bold text-emerald-700 mt-1">{moneda(cuota.descuento)}</dd></div></dl>
            {mora&&<div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100"><span className="flex items-center gap-1.5 text-xs text-slate-500"><Clock3 size={14}/>{mora.diasAtraso} día{mora.diasAtraso===1?'':'s'} de atraso</span><span className="text-sm font-extrabold text-rose-700">Mora {moneda(mora.mora?.importe)}</span></div>}
            {pago&&<div className="flex items-center justify-between gap-3 mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm"><span className="flex items-center gap-2 font-bold text-emerald-800"><CircleDollarSign size={16}/>Pago aprobado</span><span className="font-extrabold text-emerald-900">{moneda(pago.importe)}</span></div>}
            {estado==='PENDIENTE'&&esInquilino&&<button className="btn btn-primary w-full mt-4" onClick={()=>onPay(cuota)}>Presentar pago</button>}
          </article>;
        })}
      </div>
    </section>)}
  </div>;
}
