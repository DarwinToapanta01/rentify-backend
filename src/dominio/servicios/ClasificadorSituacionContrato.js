const fecha = (valor) => new Date(valor).toISOString().slice(0, 10);

export class ClasificadorSituacionContrato {
  static clasificar(contrato, ahora = new Date(), diasProximidad = 30) {
    const hoy = fecha(ahora);
    const corte = fecha(new Date(new Date(`${hoy}T00:00:00.000Z`).getTime() + diasProximidad * 86400000));
    const inicio = fecha(contrato.inicio);
    const fin = fecha(contrato.fin);
    const situaciones = [];
    if (inicio <= hoy && hoy < fin) situaciones.push('VIGENTE');
    if (contrato.estado === 'ACTIVO' && hoy < fin && fin <= corte) situaciones.push('PROXIMO_VENCER');
    if (hoy >= fin) situaciones.push('PLAZO_TERMINADO');
    const estadoOcupacion = contrato.ocupacion?.estado;
    if (estadoOcupacion === 'ENTREGA_PENDIENTE' || (hoy >= fin && estadoOcupacion !== 'ENTREGADA')) {
      situaciones.push('PENDIENTE_ENTREGA');
    }
    if (contrato.renovaciones?.some((renovacion) => renovacion.estado === 'PENDIENTE')) situaciones.push('RENOVACION_PENDIENTE');
    return situaciones;
  }
}
