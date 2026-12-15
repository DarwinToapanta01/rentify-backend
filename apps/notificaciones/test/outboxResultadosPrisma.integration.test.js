import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaClient } from '../src/infraestructura/persistencia/cliente-generado/index.js';
import { CrearEventosResultadoCorreo } from '../src/aplicacion/servicios/CrearEventosResultadoCorreo.js';
import { RegistroEntregaCorreoPrisma } from '../src/infraestructura/persistencia/RegistroEntregaCorreoPrisma.js';
import { RepositorioPublicacionResultadosPrisma } from '../src/infraestructura/outbox/RepositorioPublicacionResultadosPrisma.js';
import { eventoValido } from './fixtures.js';

const databaseUrl = process.env.TEST_NOTIFICATIONS_DATABASE_URL;
const nombreBase = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
if (databaseUrl && !/(notification|outbox).*(test)|test.*(notification|outbox)/i.test(nombreBase)) {
  throw new Error('TEST_NOTIFICATIONS_DATABASE_URL debe identificar claramente una base aislada de pruebas');
}
const pruebaPostgres = databaseUrl ? test : test.skip;

function solicitudUnica() {
  const evento = structuredClone(eventoValido());
  evento.eventId = randomUUID(); evento.aggregateId = randomUUID();
  evento.correlationId = randomUUID(); evento.deliveryId = randomUUID();
  return evento;
}

async function iniciar(registro, solicitud, fecha) {
  await registro.preparar(solicitud, fecha);
  const intentoId = randomUUID();
  const entrega = await registro.iniciarIntento(solicitud.eventId, {
    intentoId, fecha, maxIntentos: 3, ambiguedadDespuesMs: 60_000
  });
  return { entrega, intentoId };
}

async function limpiar(prisma, solicitud) {
  const entrega = await prisma.entregaCorreo.findUnique({ where: { requestedEventId: solicitud.eventId } });
  if (entrega) await prisma.eventoOutboxNotificacion.deleteMany({ where: { entregaId: entrega.id } });
  await prisma.entregaCorreo.deleteMany({ where: { requestedEventId: solicitud.eventId } });
}

pruebaPostgres('confirma entrega y crea resultado Outbox en una sola transacción', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroEntregaCorreoPrisma(prisma);
  const fabrica = new CrearEventosResultadoCorreo();
  const solicitud = solicitudUnica(); const fecha = new Date('2026-12-04T01:00:00Z');
  try {
    const { entrega, intentoId } = await iniciar(registro, solicitud, fecha);
    const eventoResultado = fabrica.entregado({ solicitud,
      entrega: { ...entrega, providerMessageId: 'smtp-confirmado' }, fecha });
    await registro.marcarEntregado(solicitud.eventId, { intentoId, fecha,
      providerMessageId: 'smtp-confirmado', eventoResultado });
    const [final, outbox] = await Promise.all([
      prisma.entregaCorreo.findUnique({ where: { requestedEventId: solicitud.eventId } }),
      prisma.eventoOutboxNotificacion.findUnique({ where: { entregaId: entrega.id } })
    ]);
    assert.equal(final.estado, 'ENTREGADO');
    assert.equal(outbox.estado, 'PENDIENTE');
    assert.deepEqual(outbox.payload, eventoResultado);
  } finally { await limpiar(prisma, solicitud); await prisma.$disconnect(); }
});

pruebaPostgres('revierte conjuntamente estado y Outbox si el resultado es inconsistente', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroEntregaCorreoPrisma(prisma); const fabrica = new CrearEventosResultadoCorreo();
  const solicitud = solicitudUnica(); const fecha = new Date('2026-12-04T01:00:00Z');
  try {
    const { entrega, intentoId } = await iniciar(registro, solicitud, fecha);
    const eventoResultado = fabrica.entregado({ solicitud,
      entrega: { ...entrega, providerMessageId: 'otro-id' }, fecha });
    await assert.rejects(registro.marcarEntregado(solicitud.eventId, { intentoId, fecha,
      providerMessageId: 'smtp-confirmado', eventoResultado }), /EVENTO_RESULTADO_INCONSISTENTE/);
    const final = await prisma.entregaCorreo.findUnique({ where: { requestedEventId: solicitud.eventId } });
    assert.equal(final.estado, 'ENVIANDO');
    assert.equal(await prisma.eventoOutboxNotificacion.count({ where: { entregaId: entrega.id } }), 0);
  } finally { await limpiar(prisma, solicitud); await prisma.$disconnect(); }
});

pruebaPostgres('una confirmación duplicada o concurrente conserva un solo resultado', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroEntregaCorreoPrisma(prisma); const fabrica = new CrearEventosResultadoCorreo();
  const solicitud = solicitudUnica(); const fecha = new Date('2026-12-04T01:00:00Z');
  try {
    const { entrega, intentoId } = await iniciar(registro, solicitud, fecha);
    const eventoResultado = fabrica.entregado({ solicitud,
      entrega: { ...entrega, providerMessageId: 'smtp-unico' }, fecha });
    const opciones = { intentoId, fecha, providerMessageId: 'smtp-unico', eventoResultado };
    const resultados = await Promise.allSettled([
      registro.marcarEntregado(solicitud.eventId, opciones), registro.marcarEntregado(solicitud.eventId, opciones)
    ]);
    assert.ok(resultados.some(({ status }) => status === 'fulfilled'));
    assert.equal(await prisma.eventoOutboxNotificacion.count({ where: { entregaId: entrega.id } }), 1);
  } finally { await limpiar(prisma, solicitud); await prisma.$disconnect(); }
});

pruebaPostgres('solo un fallo definitivo crea resultado y AMBIGUO nunca lo crea', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroEntregaCorreoPrisma(prisma); const fabrica = new CrearEventosResultadoCorreo();
  const definitiva = solicitudUnica(); const ambigua = solicitudUnica(); const fecha = new Date('2026-12-04T01:00:00Z');
  try {
    const { entrega, intentoId } = await iniciar(registro, definitiva, fecha);
    const eventoResultado = fabrica.fallido({ solicitud: definitiva,
      entrega: { ...entrega, retryable: false, ultimoError: 'SMTP_RECHAZO_PERMANENTE' }, fecha });
    await registro.marcarFallido(definitiva.eventId, { intentoId, fecha, retryable: false,
      codigoError: 'SMTP_RECHAZO_PERMANENTE', eventoResultado });
    const iniciadaAmbigua = await iniciar(registro, ambigua, fecha);
    await registro.iniciarIntento(ambigua.eventId, { intentoId: randomUUID(),
      fecha: new Date(fecha.getTime() + 61_000), maxIntentos: 3, ambiguedadDespuesMs: 60_000 });
    assert.equal(await prisma.eventoOutboxNotificacion.count({ where: { entregaId: entrega.id } }), 1);
    assert.equal(await prisma.eventoOutboxNotificacion.count({ where: { entregaId: iniciadaAmbigua.entrega.id } }), 0);
  } finally {
    await limpiar(prisma, definitiva); await limpiar(prisma, ambigua); await prisma.$disconnect();
  }
});

pruebaPostgres('reclamos Outbox son exclusivos y se recuperan tras abandono', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroEntregaCorreoPrisma(prisma); const fabrica = new CrearEventosResultadoCorreo();
  const solicitud = solicitudUnica(); const fecha = new Date(Date.now() - 1000);
  try {
    const { entrega, intentoId } = await iniciar(registro, solicitud, fecha);
    const eventoResultado = fabrica.entregado({ solicitud, entrega: { ...entrega, providerMessageId: 'smtp-reclamo' }, fecha });
    await registro.marcarEntregado(solicitud.eventId, { intentoId, fecha, providerMessageId: 'smtp-reclamo', eventoResultado });
    const repoA = new RepositorioPublicacionResultadosPrisma(prisma);
    const repoB = new RepositorioPublicacionResultadosPrisma(prisma);
    const [a, b] = await Promise.all([
      repoA.reclamarLote({ publicadorId: 'publicador-a', tamano: 1, vencimientoReclamoSegundos: 60 }),
      repoB.reclamarLote({ publicadorId: 'publicador-b', tamano: 1, vencimientoReclamoSegundos: 60 })
    ]);
    assert.equal(a.length + b.length, 1);
    const reclamado = [...a, ...b][0];
    await prisma.eventoOutboxNotificacion.update({ where: { id: reclamado.id },
      data: { reclamadoEn: new Date(Date.now() - 61_000) } });
    const recuperado = await repoB.reclamarLote({ publicadorId: 'publicador-recuperacion', tamano: 1, vencimientoReclamoSegundos: 60 });
    assert.equal(recuperado.length, 1);
    assert.equal(recuperado[0].intentos, 2);
  } finally { await limpiar(prisma, solicitud); await prisma.$disconnect(); }
});
