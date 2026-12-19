const estadosPosterioresAceptacion = new Set(['PENDIENTE_GARANTIA', 'ACTIVO', 'FINALIZADO']);
const estadosActivos = new Set(['ACTIVO', 'FINALIZADO']);

export function construirSeguimiento({ contrato, invitacion, garantia, cuotas = [], pagos = [] }) {
  const condicionesAceptadas = Boolean(contrato.aceptadoEn) || estadosPosterioresAceptacion.has(contrato.estado);
  const activado = estadosActivos.has(contrato.estado);
  const finalizado = contrato.estado === 'FINALIZADO';
  const pagosAprobados = pagos.filter(pago => pago.estado === 'APROBADO');

  return [
    {
      id: 'invitacion',
      titulo: 'Invitación creada',
      estado: invitacion ? 'completado' : 'no-disponible',
      fecha: invitacion?.creadaEn,
      detalle: invitacion ? `Estado: ${invitacion.estado.replaceAll('_', ' ')}` : 'La invitación no está incluida en la respuesta actual.'
    },
    {
      id: 'aceptacion',
      titulo: 'Invitación aceptada',
      estado: invitacion?.estado === 'ACEPTADA' ? 'completado' : 'pendiente',
      fecha: invitacion?.respondidaEn,
      detalle: invitacion?.estado === 'ACEPTADA' ? 'El arrendatario aceptó la invitación.' : 'Sin aceptación registrada.'
    },
    {
      id: 'contrato',
      titulo: 'Contrato creado',
      estado: 'completado',
      fecha: contrato.creadoEn,
      detalle: `Términos ${contrato.versionTerminos}`
    },
    {
      id: 'condiciones',
      titulo: 'Condiciones aceptadas',
      estado: condicionesAceptadas ? 'completado' : contrato.estado === 'PENDIENTE_ACEPTACION' ? 'actual' : 'pendiente',
      fecha: contrato.aceptadoEn,
      detalle: condicionesAceptadas ? 'Aceptación registrada por el arrendatario.' : 'Pendiente de aceptación.'
    },
    {
      id: 'garantia',
      titulo: 'Garantía confirmada',
      estado: garantia?.confirmadoEn ? 'completado' : contrato.estado === 'PENDIENTE_GARANTIA' ? 'actual' : activado ? 'completado' : 'pendiente',
      fecha: garantia?.confirmadoEn,
      detalle: garantia?.confirmadoEn ? 'Garantía validada por el arrendador.' : garantia ? 'Garantía registrada, pendiente de confirmación.' : 'Sin garantía registrada.'
    },
    {
      id: 'activacion',
      titulo: 'Contrato activo',
      estado: activado ? 'completado' : 'pendiente',
      fecha: contrato.ocupacion?.ocupadaEn,
      detalle: activado ? 'La ocupación está habilitada.' : 'La activación aún no está registrada.'
    },
    {
      id: 'finanzas',
      titulo: 'Cuotas y pagos',
      estado: cuotas.length || pagos.length ? 'completado' : activado && !finalizado ? 'actual' : 'pendiente',
      detalle: `${cuotas.length} cuota${cuotas.length === 1 ? '' : 's'} · ${pagosAprobados.length} pago${pagosAprobados.length === 1 ? '' : 's'} aprobado${pagosAprobados.length === 1 ? '' : 's'}`
    },
    {
      id: 'finalizacion',
      titulo: 'Contrato finalizado',
      estado: finalizado ? 'completado' : contrato.ocupacion?.estado === 'ENTREGADA' ? 'actual' : 'pendiente',
      fecha: contrato.ocupacion?.entregadaEn,
      detalle: finalizado ? 'Ciclo contractual cerrado.' : contrato.ocupacion?.estado === 'ENTREGADA' ? 'Unidad entregada; la finalización está disponible.' : 'El contrato continúa vigente.'
    }
  ];
}

export function estadoCalendario(cuota, mora) {
  if (cuota.estado === 'PAGADA') return 'PAGADA';
  if (cuota.estado === 'EN_REVISION') return 'EN_REVISION';
  return Number(mora?.diasAtraso || 0) > 0 ? 'VENCIDA' : 'PENDIENTE';
}

export function agruparCuotasPorMes(cuotas) {
  return Object.entries(cuotas.reduce((grupos, cuota) => {
    const mes = String(cuota.venceEn).slice(0, 7);
    (grupos[mes] ||= []).push(cuota);
    return grupos;
  }, {})).sort(([a], [b]) => a.localeCompare(b));
}
