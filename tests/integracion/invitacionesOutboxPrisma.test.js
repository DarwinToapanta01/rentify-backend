import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { CrearInvitacion } from '../../src/aplicacion/casos-uso/CrearInvitacion.js';
import { IntegracionOutboxInvitaciones } from '../../src/aplicacion/outbox/IntegracionOutboxInvitaciones.js';
import { RegistroOutboxPrisma } from '../../src/infraestructura/outbox/RegistroOutboxPrisma.js';
import { RepositorioInvitacionesPrisma } from '../../src/infraestructura/repositorios/RepositorioInvitacionesPrisma.js';
import { CifradorCredencialInvitacionJWE } from '../../src/infraestructura/seguridad/CifradorCredencialInvitacionJWE.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
const nombreBase = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
if (databaseUrl && !/(^|[_-])test(s|ing)?($|[_-])/i.test(nombreBase)) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base cuyo nombre indique explícitamente que es de pruebas');
}
const pruebaPostgres = databaseUrl ? test : test.skip;

class GeneradorTokenSintetico {
  constructor(token) { this.token = token; }
  generar() { return { token: this.token, hash: createHash('sha256').update(this.token).digest('hex') }; }
}

async function prepararUnidad(prisma, sufijo) {
  const arrendadorId = randomUUID();
  const propiedadId = randomUUID();
  const unidadId = randomUUID();
  await prisma.usuario.create({
    data: { id: arrendadorId, nombre: 'Prueba', apellido: 'Outbox', correo: `owner-${sufijo}@example.com`, rol: 'ARRENDADOR' }
  });
  await prisma.propiedad.create({
    data: { id: propiedadId, arrendadorId, nombre: 'Propiedad sintética', tipo: 'CASA', direccion: 'Dirección sintética' }
  });
  await prisma.unidadArrendable.create({
    data: { id: unidadId, propiedadId, codigo: `OUTBOX-${sufijo.slice(0, 8)}`, tipo: 'CASA_COMPLETA', canonBase: '100.00' }
  });
  return { arrendadorId, propiedadId, unidadId };
}

function crearCaso({ prisma, integracionOutbox, token, correos }) {
  return new CrearInvitacion({
    repositorio: new RepositorioInvitacionesPrisma(prisma),
    generadorTokens: new GeneradorTokenSintetico(token),
    servicioCorreo: { enviarInvitacion: async () => { correos.push('enviado'); } },
    integracionOutbox,
    reloj: () => new Date('2026-12-03T19:00:00.000Z')
  });
}

pruebaPostgres('invitación y evento Outbox confirman juntos y SMTP se ejecuta una vez', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const sufijo = randomUUID();
  const ids = [];
  let base;
  const token = 's'.repeat(43);
  const correos = [];
  try {
    base = await prepararUnidad(prisma, sufijo);
    const integracion = new IntegracionOutboxInvitaciones({
      registroOutbox: new RegistroOutboxPrisma(prisma),
      cifrador: new CifradorCredencialInvitacionJWE({ claveBase64Url: Buffer.alloc(32, 9).toString('base64url'), keyId: 'test-key' }),
      generarId: () => { const id = randomUUID(); ids.push(id); return id; }
    });
    const caso = crearCaso({ prisma, integracionOutbox: integracion, token, correos });
    const invitacion = await caso.ejecutar({
      unidadId: base.unidadId,
      nombreDestinatario: 'Destino', apellidoDestinatario: 'Sintético', correo: `tenant-${sufijo}@example.com`
    }, base.arrendadorId);
    const evento = await prisma.eventoOutbox.findUnique({ where: { id: ids[0] } });
    assert.ok(evento);
    assert.equal(evento.agregadoId, invitacion.id);
    assert.equal(evento.payload.eventName, 'rentify.invitations.email-requested');
    assert.equal(JSON.stringify(evento.payload).includes(token), false);
    assert.equal(correos.length, 1);
  } finally {
    await prisma.eventoOutbox.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    if (base) {
      await prisma.invitacion.deleteMany({ where: { unidadId: base.unidadId } }).catch(() => {});
      await prisma.unidadArrendable.deleteMany({ where: { id: base.unidadId } }).catch(() => {});
      await prisma.propiedad.deleteMany({ where: { id: base.propiedadId } }).catch(() => {});
      await prisma.usuario.deleteMany({ where: { id: base.arrendadorId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
});

pruebaPostgres('un fallo al escribir Outbox revierte también la invitación y no ejecuta SMTP', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const sufijo = randomUUID();
  const eventIds = [];
  let base;
  const correos = [];
  try {
    base = await prepararUnidad(prisma, sufijo);
    const registroReal = new RegistroOutboxPrisma(prisma);
    const integracion = new IntegracionOutboxInvitaciones({
      registroOutbox: {
        registrar: async (evento, opciones) => {
          eventIds.push(evento.eventId);
          await registroReal.registrar(evento, opciones);
          throw new Error('FALLO_OUTBOX_SINTETICO');
        }
      },
      cifrador: new CifradorCredencialInvitacionJWE({ claveBase64Url: Buffer.alloc(32, 4).toString('base64url'), keyId: 'test-key' })
    });
    const caso = crearCaso({ prisma, integracionOutbox: integracion, token: 'r'.repeat(43), correos });
    await assert.rejects(caso.ejecutar({
      unidadId: base.unidadId,
      nombreDestinatario: 'Rollback', apellidoDestinatario: 'Sintético', correo: `rollback-${sufijo}@example.com`
    }, base.arrendadorId), /FALLO_OUTBOX_SINTETICO/);
    assert.equal(await prisma.invitacion.count({ where: { unidadId: base.unidadId } }), 0);
    assert.equal(await prisma.eventoOutbox.count({ where: { id: { in: eventIds } } }), 0);
    assert.equal(correos.length, 0);
  } finally {
    await prisma.eventoOutbox.deleteMany({ where: { id: { in: eventIds } } }).catch(() => {});
    if (base) {
      await prisma.invitacion.deleteMany({ where: { unidadId: base.unidadId } }).catch(() => {});
      await prisma.unidadArrendable.deleteMany({ where: { id: base.unidadId } }).catch(() => {});
      await prisma.propiedad.deleteMany({ where: { id: base.propiedadId } }).catch(() => {});
      await prisma.usuario.deleteMany({ where: { id: base.arrendadorId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
});
