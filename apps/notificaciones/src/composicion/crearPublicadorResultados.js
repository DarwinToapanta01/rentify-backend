import { randomUUID } from 'node:crypto';
import { PublicarResultadosOutbox } from '../aplicacion/resultados/PublicarResultadosOutbox.js';
import { RepositorioPublicacionResultadosPrisma } from '../infraestructura/outbox/RepositorioPublicacionResultadosPrisma.js';
import { obtenerPrisma } from '../infraestructura/persistencia/clientePrisma.js';
import { PublicadorResultadosRabbitMQ } from '../infraestructura/rabbitmq/PublicadorResultadosRabbitMQ.js';

export function crearPublicadorResultados(config, { prisma = obtenerPrisma(), logger = console,
  conectar, publicadorId = randomUUID() } = {}) {
  const repositorio = new RepositorioPublicacionResultadosPrisma(prisma);
  const broker = new PublicadorResultadosRabbitMQ({ url: config.url, exchange: config.exchange, logger,
    ...(conectar ? { conectar } : {}) });
  const publicador = new PublicarResultadosOutbox({ repositorio, broker, publicadorId, logger, config });
  return { publicador, prisma };
}
