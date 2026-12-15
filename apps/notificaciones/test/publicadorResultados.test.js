import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { CrearEventosResultadoCorreo } from '../src/aplicacion/servicios/CrearEventosResultadoCorreo.js';
import { calcularBackoff, PublicarResultadosOutbox } from '../src/aplicacion/resultados/PublicarResultadosOutbox.js';
import { cargarConfiguracionPublicadorResultados } from '../src/composicion/configuracionPublicadorResultados.js';
import { ErrorPublicacionResultado, PublicadorResultadosRabbitMQ } from '../src/infraestructura/rabbitmq/PublicadorResultadosRabbitMQ.js';
import { eventoValido, loggerSilencioso } from './fixtures.js';

function registroResultado({ intentos = 1 } = {}) {
  const solicitud = eventoValido();
  const entrega = { id: randomUUID(), destinatario: solicitud.data.recipient.email,
    intentos: 1, providerMessageId: 'smtp-test' };
  const payload = new CrearEventosResultadoCorreo().entregado({ solicitud, entrega, fecha: new Date('2026-12-04T01:00:00Z') });
  return { id: payload.eventId, nombreEvento: payload.eventName, versionEsquema: 1,
    payload, correlationId: payload.correlationId, intentos };
}

function config(overrides = {}) {
  return { tamanoLote: 10, vencimientoReclamoSegundos: 60, intervaloMs: 50,
    maxIntentos: 3, backoffBaseMs: 100, backoffMaxMs: 1000, random: () => 0.5, ...overrides };
}

function repositorio(eventos) {
  const llamadas = [];
  return {
    llamadas,
    reclamarLote: async () => eventos,
    marcarPublicado: async (...args) => llamadas.push(['publicado', ...args]),
    reprogramar: async (...args) => llamadas.push(['reprogramado', ...args]),
    marcarFallido: async (...args) => llamadas.push(['fallido', ...args])
  };
}

test('publica resultado confirmado y solo entonces lo marca PUBLICADO', async () => {
  const registro = registroResultado(); const repo = repositorio([registro]); const orden = [];
  const broker = { publicar: async (mensaje) => { orden.push('confirmado'); assert.equal(mensaje.routingKey, registro.nombreEvento); }, cerrar: async () => {} };
  repo.marcarPublicado = async () => orden.push('publicado');
  const publicador = new PublicarResultadosOutbox({ repositorio: repo, broker, config: config(),
    publicadorId: 'publicador-a', logger: loggerSilencioso });
  assert.equal(await publicador.ejecutarUnaVez(), 1);
  assert.deepEqual(orden, ['confirmado', 'publicado']);
});

test('fallo del broker reprograma con backoff acotado y error sanitizado', async () => {
  const repo = repositorio([registroResultado()]);
  const broker = { publicar: async () => { throw new ErrorPublicacionResultado('BROKER_NO_DISPONIBLE'); }, cerrar: async () => {} };
  const reloj = () => new Date('2026-12-04T01:00:00Z');
  await new PublicarResultadosOutbox({ repositorio: repo, broker, config: config(), publicadorId: 'p', reloj,
    logger: loggerSilencioso }).ejecutarUnaVez();
  assert.equal(repo.llamadas[0][0], 'reprogramado');
  assert.equal(repo.llamadas[0][3].codigoError, 'BROKER_NO_DISPONIBLE');
  assert.equal(repo.llamadas[0][3].proximaPublicacionEn.toISOString(), '2026-12-04T01:00:00.100Z');
  assert.equal(calcularBackoff(20, { baseMs: 100, maxMs: 1000, random: () => 0.5 }), 1000);
});

test('agotamiento, no enrutable y payload inválido terminan FALLIDO sin filtrar detalles', async () => {
  for (const [registro, error] of [
    [registroResultado({ intentos: 3 }), new ErrorPublicacionResultado('MENSAJE_NO_ENRUTABLE')],
    [{ ...registroResultado(), payload: { secreto: 'no-publicar' } }, null]
  ]) {
    const repo = repositorio([registro]);
    const broker = { publicar: async () => { if (error) throw error; }, cerrar: async () => {} };
    await new PublicarResultadosOutbox({ repositorio: repo, broker, config: config(), publicadorId: 'p',
      logger: loggerSilencioso }).ejecutarUnaVez();
    assert.equal(repo.llamadas[0][0], 'fallido');
  }
});

function amqpFalso({ retornar = false } = {}) {
  const handlers = {}; const publicaciones = [];
  const channel = {
    async checkExchange() {},
    on(evento, callback) { handlers[evento] = callback; },
    publish(exchange, routingKey, content, options, callback) {
      publicaciones.push({ exchange, routingKey, content, options });
      if (retornar) handlers.return?.({ properties: { messageId: options.messageId } });
      setImmediate(() => callback(null));
      return true;
    },
    async close() {}
  };
  const connection = { on() {}, async createConfirmChannel() { return channel; }, async close() {} };
  return { publicaciones, conectar: async () => connection };
}

test('adaptador RabbitMQ usa confirmación, persistencia, mandatory y detecta no enrutable', async () => {
  const correcto = amqpFalso();
  const publicador = new PublicadorResultadosRabbitMQ({ url: 'amqp://test', exchange: 'rentify.events',
    conectar: correcto.conectar, logger: loggerSilencioso });
  const registro = registroResultado();
  await publicador.publicar({ id: registro.id, routingKey: registro.nombreEvento,
    payload: registro.payload, correlationId: registro.correlationId });
  assert.equal(correcto.publicaciones[0].options.persistent, true);
  assert.equal(correcto.publicaciones[0].options.mandatory, true);
  await publicador.cerrar();

  const noEnrutable = amqpFalso({ retornar: true });
  const segundo = new PublicadorResultadosRabbitMQ({ url: 'amqp://test', exchange: 'rentify.events',
    conectar: noEnrutable.conectar, logger: loggerSilencioso });
  await assert.rejects(segundo.publicar({ id: randomUUID(), routingKey: 'sin.ruta', payload: {},
    correlationId: randomUUID() }), (error) => error.codigo === 'MENSAJE_NO_ENRUTABLE');
  await segundo.cerrar();
});

test('publicador de resultados está apagado por defecto e independiente de SMTP', () => {
  assert.equal(cargarConfiguracionPublicadorResultados({}).enabled, false);
  assert.equal(cargarConfiguracionPublicadorResultados({ NOTIFICATIONS_EMAIL_MODE: 'smtp-enabled' }).enabled, false);
  assert.equal(cargarConfiguracionPublicadorResultados({ NOTIFICATIONS_RESULTS_PUBLISHER_ENABLED: 'true' }).enabled, true);
});

test('apagado ordenado espera el ciclo y cierra el broker', async () => {
  let liberar; let cierres = 0;
  const publicador = new PublicarResultadosOutbox({
    repositorio: { reclamarLote: async () => [] },
    broker: { publicar: async () => {}, cerrar: async () => { cierres += 1; } },
    config: config(), publicadorId: 'publicador-apagado', logger: loggerSilencioso,
    esperar: async () => new Promise((resolve) => { liberar = resolve; })
  });
  const ejecucion = publicador.ejecutar();
  await new Promise((resolve) => setImmediate(resolve));
  const apagado = publicador.detener();
  liberar();
  await apagado;
  await ejecucion;
  assert.equal(cierres, 1);
});
