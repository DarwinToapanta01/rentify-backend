import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export class ActualizarPerfilUsuario {
  constructor(repositorioUsuarios) {
    this.repositorioUsuarios = repositorioUsuarios;
  }

  async ejecutar(usuarioId, cambios) {
    const usuario = await this.repositorioUsuarios.buscarPorId(usuarioId);
    if (!usuario) throw new ErrorDominio('USUARIO_NO_ENCONTRADO', 'Usuario no encontrado.');
    usuario.actualizarPerfil(cambios);
    return this.repositorioUsuarios.actualizarPerfil(usuario);
  }
}
