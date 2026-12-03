export class RepositorioPublicacionOutbox {
  async reclamarLote(_opciones) { throw new Error('RepositorioPublicacionOutbox.reclamarLote no implementado'); }
  async marcarPublicado(_id, _publicadorId, _fecha) { throw new Error('RepositorioPublicacionOutbox.marcarPublicado no implementado'); }
  async reprogramar(_id, _publicadorId, _opciones) { throw new Error('RepositorioPublicacionOutbox.reprogramar no implementado'); }
  async marcarFallido(_id, _publicadorId, _codigoError) { throw new Error('RepositorioPublicacionOutbox.marcarFallido no implementado'); }
}
