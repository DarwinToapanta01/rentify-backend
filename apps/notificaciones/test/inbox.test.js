import assert from 'node:assert/strict';
import test from 'node:test';
import { InboxEventosPrisma } from '../src/infraestructura/inbox/InboxEventosPrisma.js';
import { eventoValido } from './fixtures.js';

function opciones() {
  return {
    reclamacionId: 'claim-a',
    ahora: new Date('2026-12-03T19:00:00.000Z'),
    reclamadoHasta: new Date('2026-12-03T19:00:30.000Z')
  };
}

test('registra atómicamente metadatos del evento sin almacenar el payload', async () => {
  let consulta;
  let valores;
  const tx = {
    async $queryRaw(strings, ...params) {
      consulta = strings.join('?');
      valores = params;
      return [{ eventId: eventoValido().eventId }];
    }
  };
  const prisma = { $transaction: (callback) => callback(tx) };
  const resultado = await new InboxEventosPrisma(prisma).reclamar(eventoValido(), opciones());
  assert.equal(resultado.estado, 'adquirido');
  assert.match(consulta, /ON CONFLICT \("eventId"\) DO NOTHING/);
  assert.doesNotMatch(consulta, /payload|encryptedCredential|recipient/i);
  assert.equal(valores[0], eventoValido().eventId);
});

test('reconoce un evento ya procesado', async () => {
  let consulta = 0;
  const tx = {
    async $queryRaw() { consulta += 1; return []; },
    eventoInbox: { findUnique: async () => ({ estado: 'PROCESADO', reclamadoHasta: null }) }
  };
  const prisma = { $transaction: (callback) => callback(tx) };
  assert.equal((await new InboxEventosPrisma(prisma).reclamar(eventoValido(), opciones())).estado, 'duplicado');
  assert.equal(consulta, 2);
});

test('recupera reclamaciones vencidas o eventos fallidos incrementando intentos', async () => {
  let consulta = 0;
  const tx = {
    async $queryRaw() {
      consulta += 1;
      return consulta === 1 ? [] : [{ intentos: 2 }];
    }
  };
  const prisma = { $transaction: (callback) => callback(tx) };
  const resultado = await new InboxEventosPrisma(prisma).reclamar(eventoValido(), opciones());
  assert.deepEqual(resultado, { estado: 'adquirido', intentos: 2 });
});

test('solo el propietario de la reclamación puede finalizar', async () => {
  let argumento;
  const prisma = { eventoInbox: { updateMany: async (valor) => { argumento = valor; return { count: 1 }; } } };
  await new InboxEventosPrisma(prisma).marcarProcesado(eventoValido().eventId, 'claim-a', new Date());
  assert.deepEqual(argumento.where, {
    eventId: eventoValido().eventId,
    estado: 'PROCESANDO',
    reclamadoPor: 'claim-a'
  });
});

test('rechaza una finalización cuya reclamación ya se perdió', async () => {
  const prisma = { eventoInbox: { updateMany: async () => ({ count: 0 }) } };
  await assert.rejects(
    new InboxEventosPrisma(prisma).marcarProcesado(eventoValido().eventId, 'claim-viejo', new Date()),
    /RECLAMACION_INBOX_PERDIDA/
  );
});
