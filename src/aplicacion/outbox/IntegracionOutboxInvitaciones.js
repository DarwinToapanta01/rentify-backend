import { randomUUID } from 'node:crypto';
import { EVENT_NAMES, invitationEmailRequestedV1Schema } from '@rentify/event-contracts';

export class IntegracionOutboxInvitaciones {
  constructor({ registroOutbox, cifrador, generarId = randomUUID, productor = 'rentify-monolith' }) {
    Object.assign(this, { registroOutbox, cifrador, generarId, productor });
  }

  async registrarSolicitudCorreo({ invitacion, token, ahora, cliente }) {
    const eventId = this.generarId();
    const evento = invitationEmailRequestedV1Schema.parse({
      eventId,
      schemaVersion: 1,
      occurredAt: ahora.toISOString(),
      producer: this.productor,
      correlationId: this.generarId(),
      causationId: null,
      aggregateId: invitacion.id,
      aggregateType: 'invitation',
      aggregateVersion: 1,
      deliveryId: this.generarId(),
      eventName: EVENT_NAMES.INVITATION_EMAIL_REQUESTED,
      data: {
        recipient: { email: invitacion.correo },
        template: { id: 'rental-invitation', version: 1, locale: 'es-EC' },
        expiresAt: invitacion.venceEn.toISOString(),
        encryptedCredential: await this.cifrador.cifrar(token)
      }
    });
    await this.registroOutbox.registrar(evento, { cliente });
    return evento;
  }
}
