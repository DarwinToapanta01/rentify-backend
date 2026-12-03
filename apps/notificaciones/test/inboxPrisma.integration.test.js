import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaClient } from '../src/infraestructura/persistencia/cliente-generado/index.js';
import { InboxEventosPrisma } from '../src/infraestructura/inbox/InboxEventosPrisma.js';
import { eventoValido } from './fixtures.js';

const databaseUrl = process.env.TEST_NOTIFICATIONS_DATABASE_URL;
const nombreBase = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
if (databaseUrl && !/(notification|inbox).*(test)|test.*(notification|inbox)/i.test(nombreBase)) {
  throw new Error('TEST_NOTIFICATIONS_DATABASE_URL debe identificar claramente una base aislada de pruebas');
}
const pruebaPostgres = databaseUrl ? test : test.skip;

function eventoUnico() {
  return {
    ...eventoValido(),
    eventId: randomUUID(),
    aggregateId: randomUUID(),
    correlationId: randomUUID(),
    deliveryId: randomUUID()
  };
}

function reclamar(inbox, evento, reclamacionId, ahora, duracionMs = 1000) {
  return inbox.reclamar(evento, {
    reclamacionId,
    ahora,
    reclamadoHasta: new Date(ahora.getTime() + duracionMs)
  });
}

pruebaPostgres('persiste y reconoce el duplicado después de recrear el adaptador', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const evento = eventoUnico();
  const ahora = new Date('2026-12-03T19:00:00.000Z');
  try {
    const inbox = new InboxEventosPrisma(prisma);
    assert.equal((await reclamar(inbox, evento, 'claim-a', ahora)).estado, 'adquirido');
    await inbox.marcarProcesado(evento.eventId, 'claim-a', ahora);
    const trasReinicio = new InboxEventosPrisma(prisma);
    assert.equal((await reclamar(trasReinicio, evento, 'claim-b', ahora)).estado, 'duplicado');
  } finally {
    await prisma.eventoInbox.deleteMany({ where: { eventId: evento.eventId } });
    await prisma.$disconnect();
  }
});

pruebaPostgres('solo uno de dos duplicados simultáneos adquiere la reclamación', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const evento = eventoUnico();
  const ahora = new Date('2026-12-03T19:00:00.000Z');
  const inbox = new InboxEventosPrisma(prisma);
  try {
    const resultados = await Promise.all([
      reclamar(inbox, evento, 'claim-a', ahora, 30_000),
      reclamar(inbox, evento, 'claim-b', ahora, 30_000)
    ]);
    assert.equal(resultados.filter(({ estado }) => estado === 'adquirido').length, 1);
    assert.equal(resultados.filter(({ estado }) => estado === 'ocupado').length, 1);
  } finally {
    await prisma.eventoInbox.deleteMany({ where: { eventId: evento.eventId } });
    await prisma.$disconnect();
  }
});

pruebaPostgres('recupera una reclamación expirada e incrementa intentos', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const evento = eventoUnico();
  const inbox = new InboxEventosPrisma(prisma);
  const inicial = new Date('2026-12-03T19:00:00.000Z');
  try {
    await reclamar(inbox, evento, 'claim-caido', inicial, 1000);
    const recuperado = await reclamar(inbox, evento, 'claim-nuevo', new Date('2026-12-03T19:00:02.000Z'), 1000);
    assert.deepEqual(recuperado, { estado: 'adquirido', intentos: 2 });
  } finally {
    await prisma.eventoInbox.deleteMany({ where: { eventId: evento.eventId } });
    await prisma.$disconnect();
  }
});

pruebaPostgres('un fallo persistido queda disponible para un reintento', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const evento = eventoUnico();
  const inbox = new InboxEventosPrisma(prisma);
  const ahora = new Date('2026-12-03T19:00:00.000Z');
  try {
    await reclamar(inbox, evento, 'claim-fallido', ahora);
    await inbox.marcarFallido(evento.eventId, 'claim-fallido', 'FALLO_SINTETICO');
    const reintento = await reclamar(inbox, evento, 'claim-reintento', ahora);
    assert.deepEqual(reintento, { estado: 'adquirido', intentos: 2 });
  } finally {
    await prisma.eventoInbox.deleteMany({ where: { eventId: evento.eventId } });
    await prisma.$disconnect();
  }
});
