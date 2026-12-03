import assert from 'node:assert/strict';
import test from 'node:test';
import { PublicadorRabbitMQ } from '../../src/infraestructura/rabbitmq/PublicadorRabbitMQ.js';
import { eventoOutboxValido, loggerSilencioso } from './fixtures.js';

function amqpFalso() {
  const estado = { handlers: {}, callbackConfirmacion: null, opciones: null, canalCerrado: false, conexionCerrada: false };
  const channel = {
    async checkExchange() {},
    on(nombre, callback) { estado.handlers[nombre] = callback; },
    publish(_exchange, _routingKey, _content, opciones, callback) {
      estado.opciones = opciones;
      estado.callbackConfirmacion = callback;
      return true;
    },
    async close() { estado.canalCerrado = true; }
  };
  const connection = {
    on(nombre, callback) { estado.handlers[`connection:${nombre}`] = callback; },
    async createConfirmChannel() { return channel; },
    async close() { estado.conexionCerrada = true; }
  };
  return { estado, conectar: async () => connection };
}

function publicar(publicador) {
  const payload = eventoOutboxValido();
  return publicador.publicar({
    id: payload.eventId,
    routingKey: payload.eventName,
    payload,
    correlationId: payload.correlationId
  });
}

test('publica mensajes persistentes y espera publisher confirm', async () => {
  const amqp = amqpFalso();
  const publicador = new PublicadorRabbitMQ({ url: 'amqp://test', exchange: 'rentify.events', conectar: amqp.conectar, logger: loggerSilencioso });
  const resultado = publicar(publicador);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(amqp.estado.opciones.persistent, true);
  assert.equal(amqp.estado.opciones.mandatory, true);
  amqp.estado.callbackConfirmacion(null);
  await resultado;
  await publicador.cerrar();
});

test('detecta mensajes no enrutables', async () => {
  const amqp = amqpFalso();
  const publicador = new PublicadorRabbitMQ({ url: 'amqp://test', exchange: 'rentify.events', conectar: amqp.conectar, logger: loggerSilencioso });
  const resultado = publicar(publicador);
  await new Promise((resolve) => setImmediate(resolve));
  amqp.estado.handlers.return({ properties: { messageId: eventoOutboxValido().eventId } });
  amqp.estado.callbackConfirmacion(null);
  await assert.rejects(resultado, (error) => error.codigo === 'MENSAJE_NO_ENRUTABLE');
  await publicador.cerrar();
});

test('clasifica el fallo de conexión sin revelar la URL', async () => {
  const publicador = new PublicadorRabbitMQ({
    url: 'amqp://usuario:secreto@host', exchange: 'rentify.events', logger: loggerSilencioso,
    conectar: async () => { throw new Error('fallo sintético'); }
  });
  await assert.rejects(publicar(publicador), (error) => error.codigo === 'BROKER_NO_DISPONIBLE' && !error.message.includes('secreto'));
});
