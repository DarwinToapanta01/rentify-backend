import { ErrorDominio } from '../errores/ErrorDominio.js';
import { Dinero } from '../objetos-valor/Dinero.js';
import { PeriodoArrendamiento } from '../objetos-valor/PeriodoArrendamiento.js';

const ESTADOS = new Set(['PENDIENTE', 'ACEPTADA', 'RECHAZADA']);

export class RenovacionContrato {
  constructor(datos) {
    if (!datos.contratoId || !datos.arrendadorId || !datos.inquilinoId) {
      throw new ErrorDominio('RENOVACION_INVALIDA', 'La renovación debe identificar contrato y participantes.');
    }
    if (!(datos.canonAnterior instanceof Dinero) || !(datos.canonPropuesto instanceof Dinero)) {
      throw new ErrorDominio('RENOVACION_INVALIDA', 'Los cánones de la renovación no son válidos.');
    }
    if (!ESTADOS.has(datos.estado ?? 'PENDIENTE')) throw new ErrorDominio('RENOVACION_INVALIDA', 'Estado de renovación inválido.');
    this.id = datos.id;
    this.contratoId = datos.contratoId;
    this.arrendadorId = datos.arrendadorId;
    this.inquilinoId = datos.inquilinoId;
    this.inicioAnterior = datos.inicioAnterior;
    this.finAnterior = datos.finAnterior;
    this.periodoPropuesto = new PeriodoArrendamiento(datos.inicioPropuesto, datos.finPropuesto);
    if (datos.inicioPropuesto !== datos.finAnterior) {
      throw new ErrorDominio('RENOVACION_PERIODO_INVALIDO', 'La renovación debe comenzar al terminar el período vigente.');
    }
    this.inicioPropuesto = datos.inicioPropuesto;
    this.finPropuesto = datos.finPropuesto;
    this.canonAnterior = datos.canonAnterior;
    this.canonPropuesto = datos.canonPropuesto;
    this.versionTerminos = datos.versionTerminos ?? null;
    this.estado = datos.estado ?? 'PENDIENTE';
    this.propuestaEn = datos.propuestaEn ? new Date(datos.propuestaEn) : new Date();
    this.aceptadaEn = datos.aceptadaEn ? new Date(datos.aceptadaEn) : null;
    this.rechazadaEn = datos.rechazadaEn ? new Date(datos.rechazadaEn) : null;
  }

  aceptar(inquilinoId, ahora = new Date()) {
    if (inquilinoId !== this.inquilinoId) throw new ErrorDominio('ACCESO_DENEGADO', 'La renovación pertenece a otro arrendatario.');
    if (this.estado !== 'PENDIENTE') throw new ErrorDominio('RENOVACION_NO_PENDIENTE', 'La renovación ya fue decidida.');
    this.estado = 'ACEPTADA';
    this.aceptadaEn = ahora;
  }

  rechazar(inquilinoId, ahora = new Date()) {
    if (inquilinoId !== this.inquilinoId) throw new ErrorDominio('ACCESO_DENEGADO', 'La renovación pertenece a otro arrendatario.');
    if (this.estado !== 'PENDIENTE') throw new ErrorDominio('RENOVACION_NO_PENDIENTE', 'La renovación ya fue decidida.');
    this.estado = 'RECHAZADA';
    this.rechazadaEn = ahora;
  }
}
