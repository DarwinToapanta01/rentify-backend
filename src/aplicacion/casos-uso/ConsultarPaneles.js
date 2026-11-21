import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export class ConsultarPaneles {
  constructor(repositorio) {
    this.repositorio = repositorio;
  }

  tieneCapacidad(usuario, capacidad) {
    return typeof usuario.tieneCapacidad === 'function'
      ? usuario.tieneCapacidad(capacidad)
      : (usuario.capacidades ?? [usuario.rol]).includes(capacidad);
  }

  listarContratos(usuario, filtros) {
    let relacion = filtros.relacion;
    if (relacion === 'ARRENDADOR' && !this.tieneCapacidad(usuario, 'ARRENDADOR')) {
      throw new ErrorDominio('ACCESO_DENEGADO', 'No tiene la capacidad requerida para esta consulta.');
    }
    if (relacion === 'ARRENDATARIO' && !this.tieneCapacidad(usuario, 'ARRENDATARIO')) {
      throw new ErrorDominio('ACCESO_DENEGADO', 'No tiene la capacidad requerida para esta consulta.');
    }
    if (relacion === 'TODOS') {
      const arrendador = this.tieneCapacidad(usuario, 'ARRENDADOR');
      const arrendatario = this.tieneCapacidad(usuario, 'ARRENDATARIO');
      if (!arrendador) relacion = 'ARRENDATARIO';
      else if (!arrendatario) relacion = 'ARRENDADOR';
    }
    return this.repositorio.listarContratos({ usuarioId: usuario.id, ...filtros, relacion });
  }

  async obtenerContrato(contratoId, usuario) {
    const contrato = await this.repositorio.obtenerContratoParticipante(contratoId, usuario.id);
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    const autorizado = (contrato.arrendadorId === usuario.id && this.tieneCapacidad(usuario, 'ARRENDADOR'))
      || (contrato.inquilinoId === usuario.id && this.tieneCapacidad(usuario, 'ARRENDATARIO'));
    if (!autorizado) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    return contrato;
  }

  async listarCuotas(contratoId, usuario, filtros = {}) {
    await this.obtenerContrato(contratoId, usuario);
    return this.repositorio.listarCuotas({ contratoId, usuarioId: usuario.id, ...filtros });
  }

  async listarPagos(contratoId, usuario, filtros) {
    await this.obtenerContrato(contratoId, usuario);
    return this.repositorio.listarPagos({ contratoId, usuarioId: usuario.id, ...filtros });
  }

  async obtenerGarantia(contratoId, usuario) {
    await this.obtenerContrato(contratoId, usuario);
    return this.repositorio.obtenerGarantia(contratoId, usuario.id);
  }

  async listarCargos(contratoId, usuario, filtros) {
    await this.obtenerContrato(contratoId, usuario);
    return this.repositorio.listarCargos({ contratoId, usuarioId: usuario.id, ...filtros });
  }

  resumenArrendador(usuarioId) {
    return this.repositorio.obtenerResumenArrendador(usuarioId);
  }

  resumenArrendatario(usuarioId) {
    return this.repositorio.obtenerResumenArrendatario(usuarioId);
  }
}
