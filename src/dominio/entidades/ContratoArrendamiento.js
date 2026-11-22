import { ErrorDominio } from '../errores/ErrorDominio.js';
import { Dinero } from '../objetos-valor/Dinero.js';
import { PeriodoArrendamiento } from '../objetos-valor/PeriodoArrendamiento.js';
import { ValidadorDisponibilidad } from '../servicios/ValidadorDisponibilidad.js';

const ESTADOS = new Set(['BORRADOR', 'PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO', 'FINALIZADO', 'RECHAZADO', 'CANCELADO']);

export class ContratoArrendamiento {
  constructor(datos) {
    if (!datos.unidadId || !datos.arrendadorId || !datos.inquilinoId) throw new ErrorDominio('CONTRATO_INVALIDO', 'Faltan participantes del contrato.');
    if (!(datos.canonMensual instanceof Dinero) || !(datos.montoGarantia instanceof Dinero)) throw new ErrorDominio('CONTRATO_INVALIDO', 'Los importes no son válidos.');
    if (!Number.isInteger(datos.diaVencimiento) || datos.diaVencimiento < 1 || datos.diaVencimiento > 28) {
      throw new ErrorDominio('DIA_VENCIMIENTO_INVALIDO', 'El día de vencimiento debe estar entre 1 y 28.');
    }
    if (!ESTADOS.has(datos.estado ?? 'PENDIENTE_ACEPTACION')) throw new ErrorDominio('ESTADO_CONTRATO_INVALIDO', 'Estado de contrato inválido.');
    this.id = datos.id;
    this.unidadId = datos.unidadId;
    this.arrendadorId = datos.arrendadorId;
    this.inquilinoId = datos.inquilinoId;
    this.periodo = new PeriodoArrendamiento(datos.inicio, datos.fin);
    this.inicio = datos.inicio;
    this.fin = datos.fin;
    this.canonMensual = datos.canonMensual;
    this.montoGarantia = datos.montoGarantia;
    this.diaVencimiento = datos.diaVencimiento;
    this.estado = datos.estado ?? 'PENDIENTE_ACEPTACION';
    this.versionTerminos = datos.versionTerminos ?? 'v1';
    this.aceptadoEn = datos.aceptadoEn ? new Date(datos.aceptadoEn) : null;
  }

  static crear(datos, periodosOcupados = []) {
    if (!datos.invitacionAceptada) throw new ErrorDominio('INVITACION_NO_ACEPTADA', 'Se requiere una invitación aceptada.');
    const contrato = new ContratoArrendamiento(datos);
    ValidadorDisponibilidad.validar(contrato.periodo, periodosOcupados);
    return contrato;
  }

  aceptarCondiciones(inquilinoId, ahora = new Date()) {
    if (this.inquilinoId !== inquilinoId) throw new ErrorDominio('ACCESO_DENEGADO', 'El contrato pertenece a otro arrendatario.');
    if (this.estado !== 'PENDIENTE_ACEPTACION') throw new ErrorDominio('TRANSICION_CONTRATO_INVALIDA', 'El contrato no está pendiente de aceptación.');
    this.estado = 'PENDIENTE_GARANTIA';
    this.aceptadoEn = ahora;
  }

  activar({ garantiaConfirmada, periodosOcupados = [] }) {
    if (this.estado !== 'PENDIENTE_GARANTIA') throw new ErrorDominio('TRANSICION_CONTRATO_INVALIDA', 'El contrato no está listo para activarse.');
    if (!garantiaConfirmada) throw new ErrorDominio('GARANTIA_NO_CONFIRMADA', 'La garantía debe estar confirmada antes de activar el contrato.');
    ValidadorDisponibilidad.validar(this.periodo, periodosOcupados);
    this.estado = 'ACTIVO';
  }

  finalizar({ entregaConfirmada = false } = {}) {
    if (this.estado !== 'ACTIVO') throw new ErrorDominio('TRANSICION_CONTRATO_INVALIDA', 'Solo puede finalizarse un contrato activo.');
    if (!entregaConfirmada) throw new ErrorDominio('ENTREGA_NO_CONFIRMADA', 'La unidad debe entregarse antes de finalizar el contrato.');
    this.estado = 'FINALIZADO';
  }
}
