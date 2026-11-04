import { RepositorioUsuarios } from '../../aplicacion/puertos/RepositorioUsuarios.js';
import { Usuario } from '../../dominio/entidades/Usuario.js';

export class RepositorioUsuariosPrisma extends RepositorioUsuarios {
  constructor(prisma) {
    super();
    this.db = prisma;
  }

  async buscarPorIdentidadExterna(identidadExterna) {
    const datos = await this.db.usuario.findUnique({ where: { identidadExterna } });
    return datos ? new Usuario(datos) : null;
  }

  async buscarPorId(id) {
    const datos = await this.db.usuario.findUnique({ where: { id } });
    return datos ? new Usuario(datos) : null;
  }
}
