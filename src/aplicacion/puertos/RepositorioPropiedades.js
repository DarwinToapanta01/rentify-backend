// Puerto estructural: la aplicación depende de este contrato, no de Prisma.
export class RepositorioPropiedades {
  async crear(_propiedad) { throw new Error('Pendiente de implementar'); }
  async listarPorArrendador(_arrendadorId) { throw new Error('Pendiente de implementar'); }
  async buscarPropia(_propiedadId, _arrendadorId) { throw new Error('Pendiente de implementar'); }
  async actualizarPropia(_propiedadId, _arrendadorId, _cambios) { throw new Error('Pendiente de implementar'); }
  async crearUnidades(_propiedadId, _unidades) { throw new Error('Pendiente de implementar'); }
  async listarUnidades(_propiedadId) { throw new Error('Pendiente de implementar'); }
  async buscarUnidadPropia(_unidadId, _arrendadorId) { throw new Error('Pendiente de implementar'); }
  async actualizarUnidadPropia(_unidadId, _arrendadorId, _cambios) { throw new Error('Pendiente de implementar'); }
  async consultarContratosSolapados(_unidadId, _inicio, _fin) { throw new Error('Pendiente de implementar'); }
  async consultarOcupacionesNoResueltas(_unidadId) { throw new Error('Pendiente de implementar'); }
}
