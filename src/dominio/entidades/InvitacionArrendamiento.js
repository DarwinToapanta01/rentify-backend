import { ErrorDominio } from '../errores/ErrorDominio.js';
import { EventoDominio } from '../eventos/EventoDominio.js';
import { CorreoElectronico } from '../objetos-valor/CorreoElectronico.js';

export const EstadosInvitacion = Object.freeze({
  PENDIENTE: 'PENDIENTE',
  ACEPTADA: 'ACEPTADA',
  RECHAZADA: 'RECHAZADA',
  EXPIRADA: 'EXPIRADA',
  CANCELADA: 'CANCELADA'
});

const ESTADOS = new Set(Object.values(EstadosInvitacion));
const HORAS_EXPIRACION = 24;

export class InvitacionArrendamiento {
  constructor(datos) {
    if (!datos.unidadId || !datos.arrendadorId) {
      throw new ErrorDominio('INVITACION_INVALIDA', 'La unidad y el arrendador son obligatorios.');
    }
    if (!datos.nombreDestinatario?.trim() || !datos.apellidoDestinatario?.trim()) {
      throw new ErrorDominio('DESTINATARIO_INVALIDO', 'El nombre y apellido del destinatario son obligatorios.');
    }
    if (!ESTADOS.has(datos.estado ?? EstadosInvitacion.PENDIENTE)) {
      throw new ErrorDominio('ESTADO_INVITACION_INVALIDO', 'El estado de la invitación no es válido.');
    }

    this.id = datos.id;
    this.unidadId = datos.unidadId;
    this.arrendadorId = datos.arrendadorId;
    this.destinatarioId = datos.destinatarioId ?? null;
    this.nombreDestinatario = datos.nombreDestinatario.trim();
    this.apellidoDestinatario = datos.apellidoDestinatario.trim();
    this.correo = new CorreoElectronico(datos.correo).toString();
    this.celular = datos.celular?.trim() || null;
    this.hashToken = datos.hashToken;
    this.venceEn = new Date(datos.venceEn);
    this.estado = datos.estado ?? EstadosInvitacion.PENDIENTE;
    this.estadoEnvio = datos.estadoEnvio ?? 'PENDIENTE';
    this.intentosEnvio = datos.intentosEnvio ?? 0;
    this.aceptadaEn = datos.aceptadaEn ? new Date(datos.aceptadaEn) : null;
    this.rechazadaEn = datos.rechazadaEn ? new Date(datos.rechazadaEn) : null;
    this.canceladaEn = datos.canceladaEn ? new Date(datos.canceladaEn) : null;
    this.creadoEn = datos.creadoEn ? new Date(datos.creadoEn) : null;
    this.eventos = [];
  }

  static crear(datos, ahora = new Date()) {
    const venceEn = new Date(ahora.getTime() + HORAS_EXPIRACION * 60 * 60 * 1000);
    const invitacion = new InvitacionArrendamiento({
      ...datos,
      venceEn,
      estado: EstadosInvitacion.PENDIENTE,
      estadoEnvio: 'PENDIENTE'
    });
    invitacion.eventos.push(new EventoDominio('InvitacionArrendamientoCreada', {
      unidadId: invitacion.unidadId,
      arrendadorId: invitacion.arrendadorId,
      correo: invitacion.correo,
      venceEn
    }, ahora));
    return invitacion;
  }

  estaVencida(ahora = new Date()) {
    return ahora.getTime() >= this.venceEn.getTime();
  }

  exigirPendiente(ahora = new Date()) {
    if (this.estado !== EstadosInvitacion.PENDIENTE) {
      throw new ErrorDominio('INVITACION_FINALIZADA', 'La invitación ya fue finalizada y no puede reutilizarse.');
    }
    if (this.estaVencida(ahora)) {
      throw new ErrorDominio('INVITACION_VENCIDA', 'La invitación ha expirado.');
    }
  }

  aceptar(destinatarioId, ahora = new Date()) {
    this.exigirPendiente(ahora);
    this.estado = EstadosInvitacion.ACEPTADA;
    this.destinatarioId = destinatarioId;
    this.aceptadaEn = ahora;
    this.eventos.push(new EventoDominio('InvitacionArrendamientoAceptada', { invitacionId: this.id, destinatarioId }, ahora));
  }

  rechazar(destinatarioId, ahora = new Date()) {
    this.exigirPendiente(ahora);
    this.estado = EstadosInvitacion.RECHAZADA;
    this.destinatarioId = destinatarioId;
    this.rechazadaEn = ahora;
    this.eventos.push(new EventoDominio('InvitacionArrendamientoRechazada', { invitacionId: this.id, destinatarioId }, ahora));
  }

  cancelar(ahora = new Date()) {
    this.exigirPendiente(ahora);
    this.estado = EstadosInvitacion.CANCELADA;
    this.canceladaEn = ahora;
    this.eventos.push(new EventoDominio('InvitacionArrendamientoCancelada', { invitacionId: this.id }, ahora));
  }

  renovar(hashToken, ahora = new Date()) {
    this.exigirPendiente(ahora);
    this.hashToken = hashToken;
    this.venceEn = new Date(ahora.getTime() + HORAS_EXPIRACION * 60 * 60 * 1000);
    this.estadoEnvio = 'PENDIENTE';
    this.eventos.push(new EventoDominio('InvitacionArrendamientoReenviada', { invitacionId: this.id, venceEn: this.venceEn }, ahora));
  }
}
