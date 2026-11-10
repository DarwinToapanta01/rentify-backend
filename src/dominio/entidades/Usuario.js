import { ErrorDominio } from '../errores/ErrorDominio.js';

const ROLES = new Set(['ARRENDADOR', 'ARRENDATARIO']);

export class Usuario {
  constructor({ id, identidadExterna = null, nombre, apellido, correo, celular = null, rol, capacidades, creadoEn = null }) {
    if (!id) throw new ErrorDominio('USUARIO_INVALIDO', 'El identificador del usuario es obligatorio.');
    if (!nombre?.trim() || !apellido?.trim()) {
      throw new ErrorDominio('USUARIO_INVALIDO', 'El nombre y el apellido son obligatorios.');
    }
    if (!correo?.trim() || !correo.includes('@')) {
      throw new ErrorDominio('CORREO_INVALIDO', 'El correo del usuario no es válido.');
    }
    if (!ROLES.has(rol)) throw new ErrorDominio('ROL_INVALIDO', 'El rol legado del usuario no es válido.');
    const capacidadesNormalizadas = [...new Set(capacidades ?? [rol])];
    if (!capacidadesNormalizadas.length || capacidadesNormalizadas.some((capacidad) => !ROLES.has(capacidad))) {
      throw new ErrorDominio('ROL_INVALIDO', 'Las capacidades del usuario no son válidas.');
    }

    this.id = id;
    this.identidadExterna = identidadExterna;
    this.nombre = nombre.trim();
    this.apellido = apellido.trim();
    this.correo = correo.trim().toLowerCase();
    this.celular = celular;
    this.rol = rol;
    this.capacidades = capacidadesNormalizadas;
    this.creadoEn = creadoEn;
  }

  tieneCapacidad(rol) {
    return this.capacidades.includes(rol);
  }

  actualizarPerfil({ nombre = this.nombre, apellido = this.apellido, celular = this.celular }) {
    if (!nombre?.trim() || !apellido?.trim()) {
      throw new ErrorDominio('USUARIO_INVALIDO', 'El nombre y el apellido son obligatorios.');
    }
    this.nombre = nombre.trim();
    this.apellido = apellido.trim();
    this.celular = celular?.trim() || null;
    return this;
  }
}
