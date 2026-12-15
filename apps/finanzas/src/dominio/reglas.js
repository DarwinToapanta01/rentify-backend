export class ErrorDominio extends Error{constructor(codigo,message,status=409){super(message);this.codigo=codigo;this.status=status;}}
export const exigir=(c,codigo,m,status=409)=>{if(!c)throw new ErrorDominio(codigo,m,status);};
export const centavos=(v)=>{exigir(typeof v==='string'&&/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(v),'DINERO_INVALIDO','Importe inválido.',400);const[e,d='']=v.split('.');return Number(e)*100+Number(d.padEnd(2,'0'));};
export const decimal=(c)=>(c/100).toFixed(2);
export const moraSimple=(canon,dias,porcentaje=1)=>Math.round(canon*porcentaje*dias/100);
export const descuentoPuntual=(canon,historial)=>{const ultimo=historial.findLastIndex(x=>x.descuento>0);const tres=historial.slice(ultimo+1).slice(-3);return tres.length===3&&tres.every(x=>x.aprobado&&x.diasAnticipacion>=2)?Math.round(canon*5/100):0;};
export const liquidar=(garantia,cargos)=>{const total=cargos.reduce((s,c)=>s+c,0);return{total,devolucion:Math.max(0,garantia-total),saldo:Math.max(0,total-garantia)};};
