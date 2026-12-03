import { createServer } from 'node:http';
import { ProcesarSolicitudCorreo } from '../aplicacion/casos-uso/ProcesarSolicitudCorreo.js';
import { RegistroProcesadosMemoria } from '../infraestructura/deduplicacion/RegistroProcesadosMemoria.js';
import { ConsumidorSolicitudesCorreo } from '../infraestructura/rabbitmq/ConsumidorSolicitudesCorreo.js';
import { crearAplicacion } from '../presentacion/http/crearAplicacion.js';

export function crearServicio(config, { logger = console, conectar } = {}) {
  const registroProcesados = new RegistroProcesadosMemoria();
  const procesador = new ProcesarSolicitudCorreo({ registroProcesados, logger });
  const consumidor = new ConsumidorSolicitudesCorreo({
    ...config.amqp,
    procesar: (evento) => procesador.ejecutar(evento),
    logger,
    ...(conectar ? { conectar } : {})
  });
  const app = crearAplicacion({ ...config, estaListo: () => consumidor.estaConectado() });
  const servidor = createServer(app);

  return {
    app,
    servidor,
    consumidor,
    async iniciar() {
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
      logger.info('Servicio de notificaciones detenido');
    }
  };
}
