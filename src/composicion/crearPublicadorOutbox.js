import { randomUUID } from 'node:crypto';
import { PublicarEventosOutbox } from '../aplicacion/outbox/PublicarEventosOutbox.js';
import { RepositorioPublicacionOutboxPrisma } from '../infraestructura/outbox/RepositorioPublicacionOutboxPrisma.js';
import { PublicadorRabbitMQ } from '../infraestructura/rabbitmq/PublicadorRabbitMQ.js';
import { obtenerPrisma } from '../infraestructura/persistencia/clientePrisma.js';

export function crearPublicadorOutbox(config, { prisma = obtenerPrisma(), logger = console, conectar, publicadorId = randomUUID() } = {}) {
  const repositorio = new RepositorioPublicacionOutboxPrisma(prisma);
  const broker = new PublicadorRabbitMQ({
    url: config.amqpUrl,
    exchange: config.exchange,
    logger,
    ...(conectar ? { conectar } : {})
  });
  const publicador = new PublicarEventosOutbox({
    repositorio,
    broker,
    publicadorId,
    logger,
    config
  });
  return { publicador, prisma };
}
