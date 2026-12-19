export function cedulaValida(numero) {
  if (!/^[0-9]{10}$/.test(numero)) return false;
  const provincia = Number(numero.slice(0, 2));
  if (!((provincia >= 1 && provincia <= 24) || provincia === 30) || Number(numero[2]) > 5) return false;
  const suma = [...numero.slice(0, 9)].reduce((total, digito, i) => {
    const valor = Number(digito) * (i % 2 === 0 ? 2 : 1);
    return total + (valor > 9 ? valor - 9 : valor);
  }, 0);
  return (10 - suma % 10) % 10 === Number(numero[9]);
}
export function esEcuador(pais) {
  return ['ec', 'ecu', 'ecuador', 'republica del ecuador'].includes((pais || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}
