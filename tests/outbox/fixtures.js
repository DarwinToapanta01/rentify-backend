import { EVENT_NAMES } from '@rentify/event-contracts';

export function eventoOutboxValido(overrides = {}) {
  return {
    eventId: '0f69beba-5f88-47ba-a0e4-547e10e6aba2',
    schemaVersion: 1,
    occurredAt: '2026-12-03T18:00:00.000Z',
    producer: 'outbox-test',
    correlationId: 'b8776a76-96cc-40b6-9198-cbfe3918dc35',
    causationId: null,
    aggregateId: '673d37d5-7498-4662-8ef6-212d74723e85',
    aggregateType: 'invitation',
    aggregateVersion: 1,
    deliveryId: 'c949b1d8-7d4e-43a7-a2fb-f545aef3baf7',
    eventName: EVENT_NAMES.INVITATION_EMAIL_REQUESTED,
    data: {
      recipient: { email: 'synthetic@example.com' },
      template: { id: 'rental-invitation', version: 1, locale: 'es-EC' },
      expiresAt: '2026-12-04T18:00:00.000Z',
      encryptedCredential: {
        format: 'compact-jwe',
        keyId: 'synthetic-key',
        value: 'eyJhbGciOiJkaXIifQ..YWJj.ZGVm.Z2hp'
      }
    },
    ...overrides
  };
}

export function registroReclamado(overrides = {}) {
  const payload = eventoOutboxValido();
  return {
    id: payload.eventId,
    nombreEvento: payload.eventName,
    versionEsquema: payload.schemaVersion,
    correlationId: payload.correlationId,
    payload,
    intentos: 1,
    ...overrides
  };
}

export const loggerSilencioso = { info() {}, warn() {}, error() {} };

export const configPublicador = {
  tamanoLote: 10,
  vencimientoReclamoSegundos: 60,
  intervaloMs: 1,
  maxIntentos: 3,
  backoffBaseMs: 1000,
  backoffMaxMs: 10000,
  random: () => 0.5
};
