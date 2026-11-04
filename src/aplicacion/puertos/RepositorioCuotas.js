// Puerto abstracto; la implementación con Prisma pertenece a infraestructura.
export class RepositorioCuotas {
  async buscarPorId(_id) { throw new Error('Implementar buscarPorId'); }
  async guardar(_cuota) { throw new Error('Implementar guardar'); }
}
