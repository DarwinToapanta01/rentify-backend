import { createServer } from 'node:http';
import { ProcesarSolicitudCorreo } from '../aplicacion/casos-uso/ProcesarSolicitudCorreo.js';
import { InboxEventosPrisma } from '../infraestructura/inbox/InboxEventosPrisma.js';
import { obtenerPrisma } from '../infraestructura/persistencia/clientePrisma.js';
import { ConsumidorSolicitudesCorreo } from '../infraestructura/rabbitmq/ConsumidorSolicitudesCorreo.js';
import { crearAplicacion } from '../presentacion/http/crearAplicacion.js';

export function crearServicio(config, {
  logger = console,
  conectar,
  prisma = obtenerPrisma(),
  inbox = new InboxEventosPrisma(prisma)
} = {}) {
  let baseConectada = false;
  const procesador = new ProcesarSolicitudCorreo({
    inbox,
    duracionReclamoMs: config.inbox.duracionReclamoMs,
    logger
  });
  const consumidor = new ConsumidorSolicitudesCorreo({
    ...config.amqp,
    procesar: (evento) => procesador.ejecutar(evento),
    logger,
    ...(conectar ? { conectar } : {})
  });
  const app = crearAplicacion({ ...config, estaListo: () => baseConectada && consumidor.estaConectado() });
  const servidor = createServer(app);

  return {
    app,
    servidor,
    consumidor,
    async iniciar() {
      await prisma.$connect();
      baseConectada = true;
      await new Promise((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(config.port, () => {
          servidor.off('error', reject);
          resolve();
        });
      });
      await consumidor.iniciar();
      logger.info('Servicio de notificaciones iniciado', { port: servidor.address().port, service: config.serviceName });
      return servidor.address();
    },
    async detener() {
      await consumidor.detener();
      if (servidor.listening) {
        await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
      }
      baseConectada = false;
      await prisma.$disconnect();
      logger.info('Servicio de notificaciones detenido');
    }
  };
}
