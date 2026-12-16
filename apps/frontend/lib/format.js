export const formatoMoneda = new Intl.NumberFormat('es-EC', { style:'currency', currency:'USD', minimumFractionDigits:2 });
export const moneda = valor => formatoMoneda.format(Number(valor ?? 0));
export const fechaCorta = valor => valor ? new Intl.DateTimeFormat('es-EC', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(valor)) : '—';
