import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaClient } from '../src/infraestructura/persistencia/cliente-generado/index.js';
import { RegistroEntregaCorreoPrisma } from '../src/infraestructura/persistencia/RegistroEntregaCorreoPrisma.js';
import { eventoValido } from './fixtures.js';

const databaseUrl = process.env.TEST_NOTIFICATIONS_DATABASE_URL;
const nombreBase = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
if (databaseUrl && !/(notification|delivery).*(test)|test.*(notification|delivery)/i.test(nombreBase)) {
  throw new Error('TEST_NOTIFICATIONS_DATABASE_URL debe identificar claramente una base aislada de pruebas');
}
const pruebaPostgres = databaseUrl ? test : test.skip;

function eventoUnico() {
  const evento = structuredClone(eventoValido());
  evento.eventId = randomUUID();
  evento.aggregateId = randomUUID();
  evento.correlationId = randomUUID();
  evento.deliveryId = randomUUID();
  return evento;
}

pruebaPostgres('persiste un intento y tras reinicio lo vuelve ambiguo sin crear otro intento', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const evento = eventoUnico();
  const inicial = new Date('2026-12-03T19:00:00.000Z');
  try {
    const registro = new RegistroEntregaCorreoPrisma(prisma);
    const preparada = await registro.preparar(evento, inicial);
    assert.equal(preparada.estado, 'PREPARADO');
    const iniciada = await registro.iniciarIntento(evento.eventId, {
      intentoId: randomUUID(), fecha: inicial, maxIntentos: 3, ambiguedadDespuesMs: 60_000
    });
    assert.equal(iniciada.estado, 'ENVIANDO');
    assert.equal(iniciada.intentos, 1);

    const trasReinicio = new RegistroEntregaCorreoPrisma(prisma);
    const ocupada = await trasReinicio.iniciarIntento(evento.eventId, {
      intentoId: randomUUID(), fecha: new Date('2026-12-03T19:00:30.000Z'), maxIntentos: 3, ambiguedadDespuesMs: 60_000
    });
    assert.equal(ocupada.estado, 'OCUPADO');
    const ambigua = await trasReinicio.iniciarIntento(evento.eventId, {
      intentoId: randomUUID(), fecha: new Date('2026-12-03T19:01:01.000Z'), maxIntentos: 3, ambiguedadDespuesMs: 60_000
    });
    assert.equal(ambigua.estado, 'AMBIGUO');
    assert.equal(ambigua.intentos, 1);
  } finally {
    await prisma.entregaCorreo.deleteMany({ where: { requestedEventId: evento.eventId } });
    await prisma.$disconnect();
  }
});

pruebaPostgres('un duplicado coherente conserva una sola entrega y uno conflictivo se rechaza', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const evento = eventoUnico();
  try {
    const registro = new RegistroEntregaCorreoPrisma(prisma);
    const primera = await registro.preparar(evento, new Date());
    const duplicada = await registro.preparar(structuredClone(evento), new Date());
    assert.equal(duplicada.id, primera.id);
    const conflictivo = structuredClone(evento);
    conflictivo.deliveryId = randomUUID();
    await assert.rejects(registro.preparar(conflictivo, new Date()), (error) => error.codigo === 'EVENTO_DUPLICADO_CONFLICTIVO');
  } finally {
    await prisma.entregaCorreo.deleteMany({ where: { requestedEventId: evento.eventId } });
    await prisma.$disconnect();
  }
});
