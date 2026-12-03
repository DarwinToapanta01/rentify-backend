export class RepositorioInvitaciones {
  async crearReservando(_invitacion, _ahora, { despuesDeCrear } = {}) {
    void despuesDeCrear;
    throw new Error('Pendiente de implementar');
  }
  async buscarPorHashToken(_hashToken) { throw new Error('Pendiente de implementar'); }
  async buscarPropia(_id, _arrendadorId) { throw new Error('Pendiente de implementar'); }
  async listarPorArrendador(_arrendadorId) { throw new Error('Pendiente de implementar'); }
  async listarPorDestinatario(_destinatarioId, _correo) { throw new Error('Pendiente de implementar'); }
  async finalizarPendiente(_invitacion) { throw new Error('Pendiente de implementar'); }
  async expirarPendiente(_id, _ahora) { throw new Error('Pendiente de implementar'); }
  async renovarTokenPendiente(_invitacion) { throw new Error('Pendiente de implementar'); }
  async registrarResultadoEnvio(_id, _resultado, _ahora) { throw new Error('Pendiente de implementar'); }
}
