import assert from 'node:assert/strict';
import test from 'node:test';
import { ConsumidorSolicitudesCorreo } from '../src/infraestructura/rabbitmq/ConsumidorSolicitudesCorreo.js';
import { ErrorPermanenteEvento } from '../src/dominio/errores/ErroresProcesamiento.js';
import { crearAmqpFalso, eventoValido, loggerSilencioso, mensaje, siguienteTurno } from './fixtures.js';

function crearConsumidor(amqp, overrides = {}) {
  return new ConsumidorSolicitudesCorreo({
    url: 'amqp://usuario:clave@rabbitmq:5672/rentify',
    queue: 'notifications.email-requested.q',
    prefetch: 5,
    maxRetries: 2,
    reconnectMinMs: 10,
    reconnectMaxMs: 100,
    procesar: async () => {},
    logger: loggerSilencioso,
    conectar: amqp.conectar,
    ...overrides
  });
}

test('confirma el mensaje únicamente después de procesarlo', async () => {
  const amqp = crearAmqpFalso();
  let procesado = false;
  const consumidor = crearConsumidor(amqp, { procesar: async () => { procesado = true; } });
  await consumidor.iniciar();
  const msg = mensaje(eventoValido());
  amqp.estado.callback(msg);
  await siguienteTurno();
  assert.equal(procesado, true);
  assert.deepEqual(amqp.estado.ack, [msg]);
  await consumidor.detener();
});

test('rechaza JSON o eventos inválidos sin reencolarlos', async () => {
  const amqp = crearAmqpFalso();
  const consumidor = crearConsumidor(amqp, {
    procesar: async () => { throw new ErrorPermanenteEvento('contrato inválido'); }
  });
  await consumidor.iniciar();
  const msgs = [mensaje('{'), mensaje(eventoValido())];
  for (const msg of msgs) {
    amqp.estado.callback(msg);
    await siguienteTurno();
  }
  assert.deepEqual(amqp.estado.nack.map(({ requeue }) => requeue), [false, false]);
  assert.equal(amqp.estado.enviados.length, 0);
  await consumidor.detener();
});

test('republica fallos transitorios con un contador acotado', async () => {
  const amqp = crearAmqpFalso();
  const consumidor = crearConsumidor(amqp, { procesar: async () => { throw new Error('temporal'); } });
  await consumidor.iniciar();
  const primero = mensaje(eventoValido());
  amqp.estado.callback(primero);
  await siguienteTurno();
  assert.equal(amqp.estado.enviados[0].properties.headers['x-rentify-retry-count'], 1);
  assert.deepEqual(amqp.estado.ack, [primero]);

  const agotado = mensaje(eventoValido(), { 'x-rentify-retry-count': 2 });
  amqp.estado.callback(agotado);
  await siguienteTurno();
  assert.equal(amqp.estado.nack.at(-1).requeue, false);
  await consumidor.detener();
});

test('programa reconexión con backoff cuando falla la conexión', async () => {
  let programado;
  const consumidor = crearConsumidor({ conectar: async () => { throw new Error('sin RabbitMQ'); } }, {
    programar: (callback, delay) => { programado = { callback, delay }; return 123; },
    aleatorio: () => 0.5
  });
  await consumidor.iniciar();
  assert.equal(programado.delay, 10);
  await consumidor.detener();
});

test('cierra canal y conexión durante el apagado ordenado', async () => {
  const amqp = crearAmqpFalso();
  const consumidor = crearConsumidor(amqp);
  await consumidor.iniciar();
  await consumidor.detener();
  assert.equal(amqp.estado.canalCerrado, true);
  assert.equal(amqp.estado.conexionCerrada, true);
});

test('cancela el consumo y espera entregas activas antes de cerrar', async () => {
  const amqp = crearAmqpFalso();
  let completar;
  const pendiente = new Promise((resolve) => { completar = resolve; });
  const consumidor = crearConsumidor(amqp, { procesar: async () => pendiente });
  await consumidor.iniciar();
  amqp.estado.callback(mensaje(eventoValido()));
  await siguienteTurno();
  const apagado = consumidor.detener();
  await siguienteTurno();
  assert.equal(amqp.estado.cancelado, true);
  assert.equal(amqp.estado.canalCerrado, false);
  completar();
  await apagado;
  assert.equal(amqp.estado.canalCerrado, true);
});
