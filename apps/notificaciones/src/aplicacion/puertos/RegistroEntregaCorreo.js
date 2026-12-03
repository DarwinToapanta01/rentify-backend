export class RegistroEntregaCorreo {
  async preparar(_evento, _fecha) { throw new Error('RegistroEntregaCorreo.preparar no implementado'); }
  async iniciarIntento(_eventId, _opciones) { throw new Error('RegistroEntregaCorreo.iniciarIntento no implementado'); }
  async marcarEntregado(_eventId, _opciones) { throw new Error('RegistroEntregaCorreo.marcarEntregado no implementado'); }
  async marcarFallido(_eventId, _opciones) { throw new Error('RegistroEntregaCorreo.marcarFallido no implementado'); }
}
