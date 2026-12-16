import { AlertTriangle, LoaderCircle, RefreshCw } from 'lucide-react';

export function Card({ title, subtitle, action, children, className='' }) { return <section className={`panel p-5 ${className}`}><header className="flex items-start justify-between gap-4 mb-5"><div><h2 className="font-black text-lg">{title}</h2>{subtitle&&<p className="text-slate-400 text-sm mt-1">{subtitle}</p>}</div>{action}</header>{children}</section>; }
export function Loading(){return <div className="py-12 grid place-items-center text-slate-400"><LoaderCircle className="animate-spin mb-3"/>Cargando datos reales…</div>}
export function ErrorBox({ error, retry }){return <div className="error flex items-center justify-between gap-3"><span className="flex gap-2 items-center"><AlertTriangle size={18}/>{error}</span>{retry&&<button className="btn btn-secondary" onClick={retry}><RefreshCw size={15}/>Reintentar</button>}</div>}
export function Empty({ children='No hay registros todavía.' }){return <div className="py-10 text-center text-slate-500">{children}</div>}
export function Field({ label, children }){return <label><span className="label">{label}</span>{children}</label>}
export function Modal({ title, children, close }){return <div className="fixed inset-0 bg-black/70 z-50 grid place-items-center p-4" onMouseDown={close}><div className="panel p-6 w-full max-w-xl max-h-[90vh] overflow-auto" onMouseDown={e=>e.stopPropagation()}><div className="flex justify-between mb-5"><h2 className="font-black text-xl">{title}</h2><button className="text-slate-400" onClick={close}>Cerrar</button></div>{children}</div></div>}
export function JsonId({ value }){return <code className="text-xs text-emerald-300 break-all">{value}</code>}
