import assert from 'node:assert/strict';
import test from 'node:test';
import { crearServicio } from '../src/composicion/crearServicio.js';
import { crearAmqpFalso, loggerSilencioso } from './fixtures.js';

test('inicia y detiene conjuntamente HTTP y consumidor', async () => {
  const amqp = crearAmqpFalso();
  const prisma = { conectado: false, async $connect() { this.conectado = true; }, async $disconnect() { this.conectado = false; } };
  const inbox = {
    reclamar: async () => ({ estado: 'adquirido', intentos: 1 }),
    marcarProcesado: async () => {},
    marcarFallido: async () => {}
  };
  const servicio = crearServicio({
    serviceName: 'rentify-notificaciones',
    version: '0.1.0',
    port: 0,
    inbox: { duracionReclamoMs: 1000 },
    amqp: {
      url: 'amqp://rabbitmq/rentify',
      queue: 'notifications.email-requested.q',
      prefetch: 1,
      maxRetries: 1,
      reconnectMinMs: 10,
      reconnectMaxMs: 100
    }
  }, { logger: loggerSilencioso, conectar: amqp.conectar, prisma, inbox });

  const direccion = await servicio.iniciar();
  assert.ok(direccion.port > 0);
  assert.equal(servicio.servidor.listening, true);
  await servicio.detener();
  assert.equal(servicio.servidor.listening, false);
  assert.equal(amqp.estado.conexionCerrada, true);
  assert.equal(prisma.conectado, false);
});
