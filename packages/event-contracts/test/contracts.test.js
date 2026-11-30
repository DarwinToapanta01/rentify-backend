import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EVENT_NAMES,
  invitationEmailRequestedV1Schema,
  notificationEmailDeliveredV1Schema,
  notificationEmailFailedV1Schema,
  safeParseRentifyEventV1
} from '../src/index.js';

const ids = {
  eventId: '0f69beba-5f88-47ba-a0e4-547e10e6aba2',
  correlationId: 'b8776a76-96cc-40b6-9198-cbfe3918dc35',
  aggregateId: '673d37d5-7498-4662-8ef6-212d74723e85',
  deliveryId: 'c949b1d8-7d4e-43a7-a2fb-f545aef3baf7',
  requestedEventId: '0f69beba-5f88-47ba-a0e4-547e10e6aba2'
};

const envelope = {
  eventId: ids.eventId,
  schemaVersion: 1,
  occurredAt: '2026-11-29T18:00:00.000Z',
  producer: 'rentify-monolith',
  correlationId: ids.correlationId,
  causationId: null,
  aggregateId: ids.aggregateId,
  aggregateVersion: 1,
  deliveryId: ids.deliveryId
};

function invitationRequested() {
  return {
    ...envelope,
    eventName: EVENT_NAMES.INVITATION_EMAIL_REQUESTED,
    aggregateType: 'invitation',
    data: {
      recipient: { email: 'future.tenant@example.com' },
      template: { id: 'rental-invitation', version: 1, locale: 'es-EC' },
      expiresAt: '2026-11-30T18:00:00.000Z',
      encryptedCredential: {
        format: 'compact-jwe',
        keyId: 'notifications-key-2026-01',
        value: 'eyJhbGciOiJkaXIifQ..YWJj.ZGVm.Z2hp'
      }
    }
  };
}

test('acepta rentify.invitations.email-requested v1 válido', () => {
  assert.equal(invitationEmailRequestedV1Schema.safeParse(invitationRequested()).success, true);
});

test('acepta rentify.notifications.email-delivered v1 válido', () => {
  const event = {
    ...envelope,
    eventName: EVENT_NAMES.NOTIFICATION_EMAIL_DELIVERED,
    aggregateType: 'notification',
    producer: 'notifications-service',
    causationId: ids.requestedEventId,
    data: {
      recipient: { email: 'future.tenant@example.com' },
      requestedEventId: ids.requestedEventId,
      deliveredAt: '2026-11-29T18:00:03.000Z',
      providerMessageId: 'provider-message-123'
    }
  };

  assert.equal(notificationEmailDeliveredV1Schema.safeParse(event).success, true);
  assert.equal(safeParseRentifyEventV1(event).success, true);
});

test('acepta rentify.notifications.email-failed v1 válido', () => {
  const event = {
    ...envelope,
    eventName: EVENT_NAMES.NOTIFICATION_EMAIL_FAILED,
    aggregateType: 'notification',
    producer: 'notifications-service',
    causationId: ids.requestedEventId,
    data: {
      recipient: { email: 'future.tenant@example.com' },
      requestedEventId: ids.requestedEventId,
      failedAt: '2026-11-29T18:00:03.000Z',
      attempt: 1,
      retryable: true,
      errorCode: 'SMTP_TEMPORARILY_UNAVAILABLE'
    }
  };

  assert.equal(notificationEmailFailedV1Schema.safeParse(event).success, true);
  assert.equal(safeParseRentifyEventV1(event).success, true);
});

test('rechaza un evento sin metadatos obligatorios', () => {
  const event = invitationRequested();
  delete event.correlationId;

  assert.equal(invitationEmailRequestedV1Schema.safeParse(event).success, false);
});

test('rechaza token en texto plano y campos no declarados', () => {
  const event = invitationRequested();
  event.data.token = 'plain-text-secret';

  assert.equal(invitationEmailRequestedV1Schema.safeParse(event).success, false);
});

test('rechaza credenciales que no sean JWE compacto', () => {
  const event = invitationRequested();
  event.data.encryptedCredential.value = 'plain-text-token';

  assert.equal(invitationEmailRequestedV1Schema.safeParse(event).success, false);
});

test('rechaza una expiración anterior a la ocurrencia', () => {
  const event = invitationRequested();
  event.data.expiresAt = '2026-11-28T18:00:00.000Z';

  assert.equal(invitationEmailRequestedV1Schema.safeParse(event).success, false);
});

test('rechaza nombre o versión de esquema incompatibles', () => {
  const wrongName = invitationRequested();
  wrongName.eventName = 'rentify.invitations.email-requested.v2';
  const wrongVersion = invitationRequested();
  wrongVersion.schemaVersion = 2;

  assert.equal(invitationEmailRequestedV1Schema.safeParse(wrongName).success, false);
  assert.equal(invitationEmailRequestedV1Schema.safeParse(wrongVersion).success, false);
});

test('rechaza resultados delivered y failed malformados', () => {
  const malformedDelivered = {
    ...envelope,
    eventName: EVENT_NAMES.NOTIFICATION_EMAIL_DELIVERED,
    aggregateType: 'notification',
    data: {
      recipient: { email: 'not-an-email' },
      requestedEventId: ids.requestedEventId,
      deliveredAt: 'not-a-date'
    }
  };
  const malformedFailed = {
    ...envelope,
    eventName: EVENT_NAMES.NOTIFICATION_EMAIL_FAILED,
    aggregateType: 'notification',
    data: {
      recipient: { email: 'future.tenant@example.com' },
      requestedEventId: ids.requestedEventId,
      failedAt: '2026-11-29T18:00:03.000Z',
      attempt: 0,
      retryable: 'yes',
      errorCode: ''
    }
  };

  assert.equal(notificationEmailDeliveredV1Schema.safeParse(malformedDelivered).success, false);
  assert.equal(notificationEmailFailedV1Schema.safeParse(malformedFailed).success, false);
});
