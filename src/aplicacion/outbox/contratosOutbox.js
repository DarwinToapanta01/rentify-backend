import {
  EVENT_NAMES,
  safeParseRentifyEventV1
} from '@rentify/event-contracts';

const ROUTING_KEYS = Object.freeze({
  [EVENT_NAMES.INVITATION_EMAIL_REQUESTED]: EVENT_NAMES.INVITATION_EMAIL_REQUESTED,
  [EVENT_NAMES.NOTIFICATION_EMAIL_DELIVERED]: EVENT_NAMES.NOTIFICATION_EMAIL_DELIVERED,
  [EVENT_NAMES.NOTIFICATION_EMAIL_FAILED]: EVENT_NAMES.NOTIFICATION_EMAIL_FAILED
});

export function validarEventoOutbox(evento) {
  const resultado = safeParseRentifyEventV1(evento);
  if (!resultado.success) throw new Error('EVENTO_OUTBOX_INVALIDO');
  return resultado.data;
}

export function obtenerRoutingKey(nombreEvento, versionEsquema) {
  if (versionEsquema !== 1 || !ROUTING_KEYS[nombreEvento]) {
    throw new Error('ROUTING_KEY_NO_PERMITIDA');
  }
  return ROUTING_KEYS[nombreEvento];
}
