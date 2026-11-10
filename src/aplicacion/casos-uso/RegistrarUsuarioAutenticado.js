import { randomUUID } from 'node:crypto';
import { Usuario } from '../../dominio/entidades/Usuario.js';
import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export class RegistrarUsuarioAutenticado {
  constructor(repositorioUsuarios) {
    this.repositorioUsuarios = repositorioUsuarios;
  }

  async ejecutar(identidad, perfil = {}) {
    if (!identidad?.identidadExterna) {
      throw new ErrorDominio('IDENTIDAD_INVALIDA', 'La identidad autenticada es obligatoria.');
    }
    if (identidad.correoVerificado !== true) {
      throw new ErrorDominio('CORREO_NO_VERIFICADO', 'Auth0 debe confirmar el correo electrónico antes del registro.');
    }
    const correo = identidad.correo?.trim().toLowerCase();
    if (!correo) throw new ErrorDominio('CORREO_INVALIDO', 'El token no contiene un correo confiable.');

    const existente = await this.repositorioUsuarios.buscarPorIdentidadExterna(identidad.identidadExterna);
    if (existente) return existente;

    const nombre = identidad.nombre?.trim() || perfil.nombre?.trim();
    const apellido = identidad.apellido?.trim() || perfil.apellido?.trim();
    if (!nombre || !apellido) {
      throw new ErrorDominio('PERFIL_INCOMPLETO', 'Indique nombre y apellido o inclúyalos como claims confiables de Auth0.');
    }

    const usuario = new Usuario({
      id: randomUUID(),
      identidadExterna: identidad.identidadExterna,
      nombre,
      apellido,
      correo,
      celular: perfil.celular,
      rol: 'ARRENDATARIO',
      capacidades: ['ARRENDADOR', 'ARRENDATARIO']
    });
    return this.repositorioUsuarios.registrarAutenticado(usuario);
  }
}
