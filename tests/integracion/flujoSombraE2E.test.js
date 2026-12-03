import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaClient as PrismaMonolito } from '@prisma/client';
import { CrearInvitacion } from '../../src/aplicacion/casos-uso/CrearInvitacion.js';
import { IntegracionOutboxInvitaciones } from '../../src/aplicacion/outbox/IntegracionOutboxInvitaciones.js';
import { PublicarEventosOutbox } from '../../src/aplicacion/outbox/PublicarEventosOutbox.js';
import { RegistroOutboxPrisma } from '../../src/infraestructura/outbox/RegistroOutboxPrisma.js';
import { RepositorioPublicacionOutboxPrisma } from '../../src/infraestructura/outbox/RepositorioPublicacionOutboxPrisma.js';
import { PublicadorRabbitMQ } from '../../src/infraestructura/rabbitmq/PublicadorRabbitMQ.js';
import { RepositorioInvitacionesPrisma } from '../../src/infraestructura/repositorios/RepositorioInvitacionesPrisma.js';
import { CifradorCredencialInvitacionJWE } from '../../src/infraestructura/seguridad/CifradorCredencialInvitacionJWE.js';
import { ProcesarSolicitudCorreo } from '../../apps/notificaciones/src/aplicacion/casos-uso/ProcesarSolicitudCorreo.js';
import { InboxEventosPrisma } from '../../apps/notificaciones/src/infraestructura/inbox/InboxEventosPrisma.js';
import { PrismaClient as PrismaNotificaciones } from '../../apps/notificaciones/src/infraestructura/persistencia/cliente-generado/index.js';
import { ConsumidorSolicitudesCorreo } from '../../apps/notificaciones/src/infraestructura/rabbitmq/ConsumidorSolicitudesCorreo.js';

const monolithUrl = process.env.TEST_DATABASE_URL;
const notificationsUrl = process.env.TEST_NOTIFICATIONS_DATABASE_URL;
const amqpUrl = process.env.TEST_AMQP_URL;
const habilitada = process.env.RUN_SHADOW_E2E === 'true' && monolithUrl && notificationsUrl && amqpUrl;

for (const url of [monolithUrl, notificationsUrl].filter(Boolean)) {
  const nombre = new URL(url).pathname.slice(1);
  if (!/test/i.test(nombre)) throw new Error('El E2E sombra solo admite bases cuyo nombre incluya test');
}

class GeneradorToken {
  constructor(token) { this.token = token; }
  generar() { return { token: this.token, hash: createHash('sha256').update(this.token).digest('hex') }; }
}

async function esperarHasta(comprobar, timeoutMs = 10_000) {
  const limite = Date.now() + timeoutMs;
  while (Date.now() < limite) {
    const resultado = await comprobar();
    if (resultado) return resultado;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('TIMEOUT_E2E_SOMBRA');
}

(habilitada ? test : test.skip)('flujo sombra real publica, persiste Inbox y deduplica sin duplicar SMTP', async () => {
  const monolito = new PrismaMonolito({ datasourceUrl: monolithUrl });
  const notificaciones = new PrismaNotificaciones({ datasourceUrl: notificationsUrl });
  const sufijo = randomUUID();
  const arrendadorId = randomUUID();
  const propiedadId = randomUUID();
  const unidadId = randomUUID();
  const token = 'e'.repeat(43);
  let invitacionId;
  let evento;
  let procesoPublicador;
  let publicador;
  let consumidor;
  let correos = 0;
  try {
    await monolito.usuario.create({ data: { id: arrendadorId, nombre: 'E2E', apellido: 'Sombra', correo: `owner-${sufijo}@example.com`, rol: 'ARRENDADOR' } });
    await monolito.propiedad.create({ data: { id: propiedadId, arrendadorId, nombre: 'E2E', tipo: 'CASA', direccion: 'Sintética' } });
    await monolito.unidadArrendable.create({ data: { id: unidadId, propiedadId, codigo: `E2E-${sufijo.slice(0, 8)}`, tipo: 'CASA_COMPLETA', canonBase: '100.00' } });

    const inbox = new InboxEventosPrisma(notificaciones);
    const procesador = new ProcesarSolicitudCorreo({ inbox, duracionReclamoMs: 2000, logger: { info() {}, warn() {}, error() {} } });
    consumidor = new ConsumidorSolicitudesCorreo({
      url: amqpUrl,
      queue: 'notifications.email-requested.q',
      prefetch: 1,
      maxRetries: 2,
      reconnectMinMs: 100,
      reconnectMaxMs: 1000,
      procesar: (contenido) => procesador.ejecutar(contenido),
      logger: { info() {}, warn() {}, error() {} }
    });
    await consumidor.iniciar();

    const integracion = new IntegracionOutboxInvitaciones({
      registroOutbox: new RegistroOutboxPrisma(monolito),
      cifrador: new CifradorCredencialInvitacionJWE({ claveBase64Url: Buffer.alloc(32, 6).toString('base64url'), keyId: 'e2e-test-key' })
    });
    const caso = new CrearInvitacion({
      repositorio: new RepositorioInvitacionesPrisma(monolito),
      generadorTokens: new GeneradorToken(token),
      servicioCorreo: { enviarInvitacion: async () => { correos += 1; } },
      integracionOutbox: integracion,
      reloj: () => new Date('2026-12-03T19:00:00.000Z')
    });
    const invitacion = await caso.ejecutar({
      unidadId, nombreDestinatario: 'E2E', apellidoDestinatario: 'Sintético', correo: `tenant-${sufijo}@example.com`
    }, arrendadorId);
    invitacionId = invitacion.id;
    evento = await monolito.eventoOutbox.findFirst({ where: { agregadoId: invitacionId } });
    assert.ok(evento);

    const repositorioPublicacion = new RepositorioPublicacionOutboxPrisma(monolito);
    const broker = new PublicadorRabbitMQ({ url: amqpUrl, exchange: 'rentify.events', logger: { info() {}, warn() {}, error() {} } });
    publicador = new PublicarEventosOutbox({
      repositorio: repositorioPublicacion,
      broker,
      publicadorId: randomUUID(),
      logger: { info() {}, warn() {}, error() {} },
      config: {
        tamanoLote: 10, vencimientoReclamoSegundos: 10, intervaloMs: 50,
        maxIntentos: 3, backoffBaseMs: 100, backoffMaxMs: 1000, random: () => 0.5
      }
    });
    procesoPublicador = publicador.ejecutar();

    await esperarHasta(() => notificaciones.eventoInbox.findUnique({ where: { eventId: evento.id } }));
    await esperarHasta(async () => (await monolito.eventoOutbox.findUnique({ where: { id: evento.id } }))?.estado === 'PUBLICADO');
    await publicador.detener();
    await procesoPublicador;

    const brokerDuplicado = new PublicadorRabbitMQ({ url: amqpUrl, exchange: 'rentify.events', logger: { info() {}, warn() {}, error() {} } });
    await brokerDuplicado.publicar({ id: evento.id, routingKey: evento.nombreEvento, payload: evento.payload, correlationId: evento.correlationId });
    await brokerDuplicado.cerrar();
    await new Promise((resolve) => setTimeout(resolve, 300));

    const recibido = await notificaciones.eventoInbox.findUnique({ where: { eventId: evento.id } });
    assert.equal(recibido.estado, 'PROCESADO');
    assert.equal(recibido.intentos, 1);
    assert.equal(correos, 1);
    assert.equal(JSON.stringify(evento.payload).includes(token), false);
  } finally {
    if (publicador) await publicador.detener().catch(() => {});
    if (procesoPublicador) await procesoPublicador.catch(() => {});
    if (consumidor) await consumidor.detener().catch(() => {});
    if (evento) await notificaciones.eventoInbox.deleteMany({ where: { eventId: evento.id } }).catch(() => {});
    if (evento) await monolito.eventoOutbox.deleteMany({ where: { id: evento.id } }).catch(() => {});
    if (invitacionId) await monolito.invitacion.deleteMany({ where: { id: invitacionId } }).catch(() => {});
    await monolito.unidadArrendable.deleteMany({ where: { id: unidadId } }).catch(() => {});
    await monolito.propiedad.deleteMany({ where: { id: propiedadId } }).catch(() => {});
    await monolito.usuario.deleteMany({ where: { id: arrendadorId } }).catch(() => {});
    await monolito.$disconnect();
    await notificaciones.$disconnect();
  }
});
