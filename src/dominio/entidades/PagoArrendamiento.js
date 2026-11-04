import { ErrorDominio } from '../errores/ErrorDominio.js';
import { Dinero } from '../objetos-valor/Dinero.js';

export class PagoArrendamiento {
  constructor(datos) {
    if (!datos.cuotaId || !datos.inquilinoId || !(datos.importe instanceof Dinero)) throw new ErrorDominio('PAGO_INVALIDO', 'Datos de pago inválidos.');
    if (!['EFECTIVO', 'TRANSFERENCIA'].includes(datos.medio)) throw new ErrorDominio('MEDIO_PAGO_INVALIDO', 'Medio de pago inválido.');
    if (datos.medio === 'TRANSFERENCIA' && datos.referencia && datos.referencia.length > 100) throw new ErrorDominio('REFERENCIA_INVALIDA', 'Referencia inválida.');
    this.id = datos.id;
    this.cuotaId = datos.cuotaId;
    this.inquilinoId = datos.inquilinoId;
    this.importe = datos.importe;
    this.medio = datos.medio;
    this.referencia = datos.referencia ?? null;
    this.estado = datos.estado ?? 'PENDIENTE_APROBACION';
    this.presentadoEn = new Date(datos.presentadoEn);
    this.revisadoEn = datos.revisadoEn ? new Date(datos.revisadoEn) : null;
    this.observacion = datos.observacion ?? null;
  }

  aprobar(totalExigible, ahora = new Date()) {
    if (this.estado !== 'PENDIENTE_APROBACION') throw new ErrorDominio('PAGO_YA_REVISADO', 'El pago ya fue revisado.');
    if (!(totalExigible instanceof Dinero) || this.importe.centavos < totalExigible.centavos) throw new ErrorDominio('IMPORTE_INSUFICIENTE', 'El importe no cubre la cuota y la mora.');
    this.estado = 'APROBADO';
    this.revisadoEn = ahora;
  }

  rechazar(observacion, ahora = new Date()) {
    if (this.estado !== 'PENDIENTE_APROBACION') throw new ErrorDominio('PAGO_YA_REVISADO', 'El pago ya fue revisado.');
    this.estado = 'RECHAZADO';
    this.observacion = observacion?.trim() || null;
    this.revisadoEn = ahora;
  }
}
