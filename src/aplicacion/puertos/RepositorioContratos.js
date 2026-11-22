export class RepositorioContratos {
  async buscarInvitacionAceptada(_id, _arrendadorId) { throw new Error('Implementar'); }
  async listarPeriodosOcupados(_unidadId, _excluirContratoId) { throw new Error('Implementar'); }
  async crearReservando(_contrato, _invitacionId) { throw new Error('Implementar'); }
  async buscarContrato(_id) { throw new Error('Implementar'); }
  async buscarContratoArrendador(_id, _arrendadorId) { throw new Error('Implementar'); }
  async buscarContratoInquilino(_id, _inquilinoId) { throw new Error('Implementar'); }
  async buscarContratoParticipante(_id, _usuarioId) { throw new Error('Implementar'); }
  async cambiarEstado(_contrato, _estadoEsperado) { throw new Error('Implementar'); }
  async registrarGarantia(_garantia, _inquilinoId) { throw new Error('Implementar'); }
  async confirmarGarantia(_contratoId, _arrendadorId, _confirmadoEn) { throw new Error('Implementar'); }
  async activarContrato(_contrato) { throw new Error('Implementar'); }
  async listarCuotas(_contratoId) { throw new Error('Implementar'); }
  async crearCuota(_cuota, _arrendadorId) { throw new Error('Implementar'); }
  async buscarCuotaInquilino(_id, _inquilinoId) { throw new Error('Implementar'); }
  async buscarCuotaArrendador(_id, _arrendadorId) { throw new Error('Implementar'); }
  async buscarCuotaParticipante(_id, _usuarioId) { throw new Error('Implementar'); }
  async registrarPago(_cuota, _pago) { throw new Error('Implementar'); }
  async buscarPagoArrendador(_id, _arrendadorId) { throw new Error('Implementar'); }
  async aprobarPago(_pago, _cuota) { throw new Error('Implementar'); }
  async rechazarPago(_pago, _cuota) { throw new Error('Implementar'); }
  async actualizarCanonCuota(_cuota, _arrendadorId) { throw new Error('Implementar'); }
  async crearCargo(_datos, _arrendadorId) { throw new Error('Implementar'); }
  async aprobarCargo(_id, _arrendadorId, _ahora) { throw new Error('Implementar'); }
  async liquidarGarantiaAtomica(_operacion) { throw new Error('Implementar'); }
  async proponerRenovacionAtomica(_renovacion) { throw new Error('Implementar'); }
  async buscarRenovacionInquilino(_id, _inquilinoId) { throw new Error('Implementar'); }
  async aceptarRenovacionAtomica(_renovacion) { throw new Error('Implementar'); }
  async rechazarRenovacion(_renovacion) { throw new Error('Implementar'); }
  async listarRenovaciones(_contratoId, _usuarioId) { throw new Error('Implementar'); }
  async buscarOcupacionParticipante(_contratoId, _usuarioId) { throw new Error('Implementar'); }
  async solicitarEntregaAtomica(_contratoId, _inquilinoId, _ahora) { throw new Error('Implementar'); }
  async confirmarEntregaAtomica(_contratoId, _arrendadorId, _ahora) { throw new Error('Implementar'); }
  async finalizarConEntrega(_contratoId, _arrendadorId) { throw new Error('Implementar'); }
  async listarContratosCiclo(_usuarioId, _relacion) { throw new Error('Implementar'); }
}
