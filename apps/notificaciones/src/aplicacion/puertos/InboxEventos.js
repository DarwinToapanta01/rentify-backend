export class InboxEventos {
  async reclamar(_evento, _opciones) { throw new Error('InboxEventos.reclamar no implementado'); }
  async marcarProcesado(_eventId, _reclamacionId, _fecha) { throw new Error('InboxEventos.marcarProcesado no implementado'); }
  async marcarFallido(_eventId, _reclamacionId, _codigoError) { throw new Error('InboxEventos.marcarFallido no implementado'); }
}
