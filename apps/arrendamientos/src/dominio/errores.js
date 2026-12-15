export class ErrorDominio extends Error { constructor(codigo, message, status=409){ super(message); this.codigo=codigo; this.status=status; } }
export const exigir = (condicion,codigo,mensaje,status=409) => { if(!condicion) throw new ErrorDominio(codigo,mensaje,status); };
