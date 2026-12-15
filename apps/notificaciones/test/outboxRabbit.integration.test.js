import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import amqp from 'amqplib';
import { PrismaClient } from '../src/infraestructura/persistencia/cliente-generado/index.js';
import { CrearEventosResultadoCorreo } from '../src/aplicacion/servicios/CrearEventosResultadoCorreo.js';
import { PublicarResultadosOutbox } from '../src/aplicacion/resultados/PublicarResultadosOutbox.js';
import { RegistroEntregaCorreoPrisma } from '../src/infraestructura/persistencia/RegistroEntregaCorreoPrisma.js';
import { RepositorioPublicacionResultadosPrisma } from '../src/infraestructura/outbox/RepositorioPublicacionResultadosPrisma.js';
import { PublicadorResultadosRabbitMQ } from '../src/infraestructura/rabbitmq/PublicadorResultadosRabbitMQ.js';
import { eventoValido, loggerSilencioso } from './fixtures.js';

const databaseUrl = process.env.TEST_NOTIFICATIONS_DATABASE_URL;
const amqpUrl = process.env.TEST_NOTIFICATIONS_AMQP_URL;
const exchange = process.env.TEST_NOTIFICATIONS_RESULTS_EXCHANGE ?? 'rentify.events';
const queue = process.env.TEST_NOTIFICATIONS_RESULTS_QUEUE ?? 'notifications.results.test.q';
const pruebaRabbit = databaseUrl && amqpUrl ? test : test.skip;

function solicitudUnica() {
  const evento = structuredClone(eventoValido());
  evento.eventId = randomUUID(); evento.aggregateId = randomUUID();
  evento.correlationId = randomUUID(); evento.deliveryId = randomUUID();
  return evento;
}

pruebaRabbit('publica resultado durable con confirmación real y lo marca PUBLICADO', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroEntregaCorreoPrisma(prisma);
  const solicitud = solicitudUnica(); const fecha = new Date(Date.now() - 1000);
  let entrega;
  const broker = new PublicadorResultadosRabbitMQ({ url: amqpUrl, exchange, logger: loggerSilencioso });
  try {
    await registro.preparar(solicitud, fecha);
    const intentoId = randomUUID();
    entrega = await registro.iniciarIntento(solicitud.eventId, { intentoId, fecha,
      maxIntentos: 3, ambiguedadDespuesMs: 60_000 });
    const eventoResultado = new CrearEventosResultadoCorreo().entregado({ solicitud,
      entrega: { ...entrega, providerMessageId: 'smtp-simulado-confirmado' }, fecha });
    await registro.marcarEntregado(solicitud.eventId, { intentoId, fecha,
      providerMessageId: 'smtp-simulado-confirmado', eventoResultado });

    const publicador = new PublicarResultadosOutbox({
      repositorio: new RepositorioPublicacionResultadosPrisma(prisma), broker,
      publicadorId: randomUUID(), logger: loggerSilencioso,
      config: { tamanoLote: 10, vencimientoReclamoSegundos: 60, intervaloMs: 50,
        maxIntentos: 3, backoffBaseMs: 100, backoffMaxMs: 1000, random: () => 0.5 }
    });
    assert.equal(await publicador.ejecutarUnaVez(), 1);
    const outbox = await prisma.eventoOutboxNotificacion.findUnique({ where: { entregaId: entrega.id } });
    assert.equal(outbox.estado, 'PUBLICADO');

    const conexion = await amqp.connect(amqpUrl); const canal = await conexion.createChannel();
    const mensaje = await canal.get(queue, { noAck: false });
    assert.ok(mensaje);
    assert.equal(JSON.parse(mensaje.content.toString()).eventId, eventoResultado.eventId);
    canal.ack(mensaje); await canal.close(); await conexion.close();
  } finally {
    await broker.cerrar();
    if (entrega) await prisma.eventoOutboxNotificacion.deleteMany({ where: { entregaId: entrega.id } });
    await prisma.entregaCorreo.deleteMany({ where: { requestedEventId: solicitud.eventId } });
    await prisma.$disconnect();
  }
});

pruebaRabbit('RabbitMQ real devuelve MENSAJE_NO_ENRUTABLE para una ruta sin binding', async () => {
  const broker = new PublicadorResultadosRabbitMQ({ url: amqpUrl, exchange, logger: loggerSilencioso });
  try {
    await assert.rejects(broker.publicar({ id: randomUUID(), routingKey: `sin.ruta.${randomUUID()}`,
      payload: { prueba: true }, correlationId: randomUUID() }), (error) => error.codigo === 'MENSAJE_NO_ENRUTABLE');
  } finally { await broker.cerrar(); }
});
