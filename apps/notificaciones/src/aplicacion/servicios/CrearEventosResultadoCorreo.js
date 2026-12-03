import { randomUUID } from 'node:crypto';
import { EVENT_NAMES, notificationEmailDeliveredV1Schema, notificationEmailFailedV1Schema } from '@rentify/event-contracts';

export class CrearEventosResultadoCorreo {
  constructor({ generarId = randomUUID, productor = 'rentify-notificaciones' } = {}) {
    this.generarId = generarId;
    this.productor = productor;
  }
  entregado({ solicitud, entrega, fecha }) {
    return notificationEmailDeliveredV1Schema.parse({
      ...this.#sobre(solicitud, entrega, fecha), eventName: EVENT_NAMES.NOTIFICATION_EMAIL_DELIVERED,
      data: { recipient: { email: entrega.destinatario }, requestedEventId: solicitud.eventId, deliveredAt: fecha.toISOString(), providerMessageId: entrega.providerMessageId }
    });
  }
  fallido({ solicitud, entrega, fecha }) {
    return notificationEmailFailedV1Schema.parse({
      ...this.#sobre(solicitud, entrega, fecha), eventName: EVENT_NAMES.NOTIFICATION_EMAIL_FAILED,
      data: { recipient: { email: entrega.destinatario }, requestedEventId: solicitud.eventId, failedAt: fecha.toISOString(), attempt: entrega.intentos, retryable: Boolean(entrega.retryable), errorCode: entrega.ultimoError }
    });
  }
  #sobre(solicitud, entrega, fecha) {
    return { eventId: this.generarId(), schemaVersion: 1, occurredAt: fecha.toISOString(), producer: this.productor,
      correlationId: solicitud.correlationId, causationId: solicitud.eventId, aggregateId: entrega.id,
      aggregateType: 'notification', aggregateVersion: 1, deliveryId: this.generarId() };
  }
}
