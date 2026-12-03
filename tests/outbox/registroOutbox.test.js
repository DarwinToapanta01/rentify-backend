import assert from 'node:assert/strict';
import test from 'node:test';
import { RegistroOutboxPrisma } from '../../src/infraestructura/outbox/RegistroOutboxPrisma.js';
import { eventoOutboxValido } from './fixtures.js';

test('registra un evento validado con los metadatos requeridos', async () => {
  let datos;
  const cliente = { eventoOutbox: { create: async (argumento) => { datos = argumento.data; return argumento.data; } } };
  const registro = new RegistroOutboxPrisma({ eventoOutbox: { create() { throw new Error('no debe usarse'); } } });
  await registro.registrar(eventoOutboxValido(), { cliente });
  assert.equal(datos.id, eventoOutboxValido().eventId);
  assert.equal(datos.nombreEvento, 'rentify.invitations.email-requested');
  assert.equal(datos.versionEsquema, 1);
  assert.equal(datos.payload.data.recipient.email, 'synthetic@example.com');
});

test('rechaza el evento antes de escribir si no cumple los contratos compartidos', async () => {
  let escrituras = 0;
  const registro = new RegistroOutboxPrisma({ eventoOutbox: { create: async () => { escrituras += 1; } } });
  const invalido = eventoOutboxValido();
  invalido.data.encryptedCredential.value = 'token-plano';
  await assert.rejects(registro.registrar(invalido), /EVENTO_OUTBOX_INVALIDO/);
  assert.equal(escrituras, 0);
});

test('usa el cliente transaccional recibido sin abrir una segunda transacción', async () => {
  let usado = false;
  const tx = { eventoOutbox: { create: async () => { usado = true; } } };
  const prisma = { $transaction() { throw new Error('no debe abrir otra transacción'); } };
  await new RegistroOutboxPrisma(prisma).registrar(eventoOutboxValido(), { cliente: tx });
  assert.equal(usado, true);
});

test('la escritura de negocio y Outbox pueden revertirse juntas', async () => {
  const persistido = { negocio: [], outbox: [] };
  const prisma = {
    async $transaction(callback) {
      const temporal = { negocio: [...persistido.negocio], outbox: [...persistido.outbox] };
      const tx = {
        negocio: { create: async ({ data }) => temporal.negocio.push(data) },
        eventoOutbox: { create: async ({ data }) => temporal.outbox.push(data) }
      };
      try {
        await callback(tx);
        Object.assign(persistido, temporal);
      } catch (error) {
        throw error;
      }
    }
  };
  const registro = new RegistroOutboxPrisma(prisma);
  await assert.rejects(prisma.$transaction(async (tx) => {
    await tx.negocio.create({ data: { id: 'negocio-sintetico' } });
    await registro.registrar(eventoOutboxValido(), { cliente: tx });
    throw new Error('forzar rollback');
  }), /forzar rollback/);
  assert.deepEqual(persistido, { negocio: [], outbox: [] });
});
