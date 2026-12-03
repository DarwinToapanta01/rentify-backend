import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { RegistroOutboxPrisma } from '../../src/infraestructura/outbox/RegistroOutboxPrisma.js';
import { RepositorioPublicacionOutboxPrisma } from '../../src/infraestructura/outbox/RepositorioPublicacionOutboxPrisma.js';
import { eventoOutboxValido } from '../outbox/fixtures.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
const nombreBase = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
if (databaseUrl && !/(^|[_-])test(s|ing)?($|[_-])/i.test(nombreBase)) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base cuyo nombre indique explícitamente que es de pruebas');
}

const pruebaPostgres = databaseUrl ? test : test.skip;

function eventoUnico() {
  const evento = eventoOutboxValido({
    eventId: randomUUID(),
    correlationId: randomUUID(),
    aggregateId: randomUUID(),
    deliveryId: randomUUID()
  });
  return evento;
}

pruebaPostgres('PostgreSQL aislado revierte dato de negocio y Outbox en conjunto', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroOutboxPrisma(prisma);
  const evento = eventoUnico();
  try {
    await assert.rejects(prisma.$transaction(async (tx) => {
      await registro.registrar(evento, { cliente: tx });
      throw new Error('rollback sintético');
    }), /rollback sintético/);
    assert.equal(await prisma.eventoOutbox.count({ where: { id: evento.eventId } }), 0);
  } finally {
    await prisma.$disconnect();
  }
});

pruebaPostgres('SKIP LOCKED evita reclamos concurrentes y recupera uno vencido', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const registro = new RegistroOutboxPrisma(prisma);
  const repositorio = new RepositorioPublicacionOutboxPrisma(prisma);
  const eventos = [eventoUnico(), eventoUnico()];
  const ids = eventos.map((evento) => evento.eventId);
  try {
    for (const evento of eventos) await registro.registrar(evento);
    const [loteA, loteB] = await Promise.all([
      repositorio.reclamarLote({ publicadorId: 'integration-worker-a', tamano: 1, vencimientoReclamoSegundos: 60 }),
      repositorio.reclamarLote({ publicadorId: 'integration-worker-b', tamano: 1, vencimientoReclamoSegundos: 60 })
    ]);
    assert.equal(loteA.length, 1);
    assert.equal(loteB.length, 1);
    assert.notEqual(loteA[0].id, loteB[0].id);

    await prisma.eventoOutbox.update({
      where: { id: loteA[0].id },
      data: { reclamadoEn: new Date(Date.now() - 10_000) }
    });
    const recuperado = await repositorio.reclamarLote({
      publicadorId: 'integration-worker-c', tamano: 1, vencimientoReclamoSegundos: 5
    });
    assert.equal(recuperado[0].id, loteA[0].id);
  } finally {
    await prisma.eventoOutbox.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  }
});
