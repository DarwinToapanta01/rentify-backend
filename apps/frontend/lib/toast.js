export function crearToast(mensaje, tipo = 'success') {
  const texto = String(mensaje ?? '').trim();
  if (!texto) throw new Error('MENSAJE_TOAST_REQUERIDO');
  if (!['success', 'error'].includes(tipo)) throw new Error('TIPO_TOAST_INVALIDO');
  return { mensaje: texto.slice(0, 300), tipo };
}
