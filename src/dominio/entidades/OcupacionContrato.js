import { ErrorDominio } from '../errores/ErrorDominio.js';

const ESTADOS = new Set(['DESCONOCIDA', 'OCUPADA', 'ENTREGA_PENDIENTE', 'ENTREGADA']);

export class OcupacionContrato {
  constructor(datos) {
    if (!datos.contratoId || !datos.unidadId || !ESTADOS.has(datos.estado)) {
      throw new ErrorDominio('OCUPACION_INVALIDA', 'La ocupación contractual no es válida.');
    }
    this.id = datos.id;
    this.contratoId = datos.contratoId;
    this.unidadId = datos.unidadId;
    this.estado = datos.estado;
    this.ocupadaEn = datos.ocupadaEn ? new Date(datos.ocupadaEn) : null;
    this.solicitadaEn = datos.solicitadaEn ? new Date(datos.solicitadaEn) : null;
    this.solicitadaPorId = datos.solicitadaPorId ?? null;
    this.entregadaEn = datos.entregadaEn ? new Date(datos.entregadaEn) : null;
    this.confirmadaPorId = datos.confirmadaPorId ?? null;
  }

  solicitarEntrega(inquilinoId, contratoInquilinoId, ahora = new Date()) {
    if (inquilinoId !== contratoInquilinoId) throw new ErrorDominio('ACCESO_DENEGADO', 'El contrato pertenece a otro arrendatario.');
    if (this.estado === 'ENTREGADA') throw new ErrorDominio('UNIDAD_YA_ENTREGADA', 'La unidad ya fue entregada.');
    if (this.estado === 'ENTREGA_PENDIENTE') return false;
    this.estado = 'ENTREGA_PENDIENTE';
    this.solicitadaEn = ahora;
    this.solicitadaPorId = inquilinoId;
    return true;
  }

  confirmarEntrega(arrendadorId, contratoArrendadorId, ahora = new Date()) {
    if (arrendadorId !== contratoArrendadorId) throw new ErrorDominio('ACCESO_DENEGADO', 'El contrato pertenece a otro arrendador.');
    if (this.estado === 'ENTREGADA') return false;
    if (this.estado !== 'ENTREGA_PENDIENTE') throw new ErrorDominio('ENTREGA_NO_SOLICITADA', 'El arrendatario debe solicitar la entrega primero.');
    this.estado = 'ENTREGADA';
    this.entregadaEn = ahora;
    this.confirmadaPorId = arrendadorId;
    return true;
  }
}
