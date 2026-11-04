import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export class ObtenerUsuarioActual {
  constructor(repositorioUsuarios) {
    this.repositorioUsuarios = repositorioUsuarios;
  }

  async ejecutar(identidadExterna) {
    if (!identidadExterna) {
      throw new ErrorDominio('IDENTIDAD_INVALIDA', 'La identidad externa es obligatoria.');
    }
    const usuario = await this.repositorioUsuarios.buscarPorIdentidadExterna(identidadExterna);
    if (!usuario) {
      throw new ErrorDominio('USUARIO_NO_REGISTRADO', 'La identidad autenticada no está vinculada a Rentify.');
    }
    return usuario;
  }
}
