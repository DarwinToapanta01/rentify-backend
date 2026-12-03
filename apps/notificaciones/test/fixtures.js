import { EVENT_NAMES } from '@rentify/event-contracts';

export function eventoValido() {
  return {
    eventId: '0f69beba-5f88-47ba-a0e4-547e10e6aba2',
    schemaVersion: 1,
    occurredAt: '2026-11-29T18:00:00.000Z',
    producer: 'rentify-monolith',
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
      expiresAt: '2026-11-30T18:00:00.000Z',
      encryptedCredential: {
        format: 'compact-jwe',
        keyId: 'test-key',
        value: 'eyJhbGciOiJkaXIifQ..YWJj.ZGVm.Z2hp'
      }
    }
  };
}

export const loggerSilencioso = {
  info() {},
  warn() {},
  error() {}
};

export function crearAmqpFalso() {
  const estado = { callback: null, ack: [], nack: [], enviados: [], cancelado: false, canalCerrado: false, conexionCerrada: false };
  const channel = {
    async prefetch() {},
    async checkQueue() {},
    on() {},
    async consume(_queue, callback) { estado.callback = callback; return { consumerTag: 'consumer-test' }; },
    async cancel() { estado.cancelado = true; },
    ack(message) { estado.ack.push(message); },
    nack(message, allUpTo, requeue) { estado.nack.push({ message, allUpTo, requeue }); },
    sendToQueue(queue, content, properties) { estado.enviados.push({ queue, content, properties }); return true; },
    async waitForConfirms() {},
    async close() { estado.canalCerrado = true; }
  };
  const connection = {
    on() {},
    async createConfirmChannel() { return channel; },
    async close() { estado.conexionCerrada = true; }
  };
  return { estado, channel, connection, conectar: async () => connection };
}

export function mensaje(contenido, headers = {}) {
  return {
    content: Buffer.from(typeof contenido === 'string' ? contenido : JSON.stringify(contenido)),
    properties: { contentType: 'application/json', headers }
  };
}

export async function siguienteTurno() {
  await new Promise((resolve) => setImmediate(resolve));
}
