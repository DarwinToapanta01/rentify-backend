import { createServer } from 'node:http';
import { ProcesarCorreoInvitacion } from '../aplicacion/casos-uso/ProcesarCorreoInvitacion.js';
import { ProcesarSolicitudCorreo } from '../aplicacion/casos-uso/ProcesarSolicitudCorreo.js';
import { CrearEventosResultadoCorreo } from '../aplicacion/servicios/CrearEventosResultadoCorreo.js';
import { ConstructorCorreoInvitacion } from '../infraestructura/correo/ConstructorCorreoInvitacion.js';
import { TransporteSMTP } from '../infraestructura/correo/TransporteSMTP.js';
import { InboxEventosPrisma } from '../infraestructura/inbox/InboxEventosPrisma.js';
import { obtenerPrisma } from '../infraestructura/persistencia/clientePrisma.js';
import { RegistroEntregaCorreoPrisma } from '../infraestructura/persistencia/RegistroEntregaCorreoPrisma.js';
import { ConsumidorSolicitudesCorreo } from '../infraestructura/rabbitmq/ConsumidorSolicitudesCorreo.js';
import { DescifradorCredencialJWE } from '../infraestructura/seguridad/DescifradorCredencialJWE.js';
import { crearAplicacion } from '../presentacion/http/crearAplicacion.js';

export function crearServicio(config, { logger = console, conectar, prisma = obtenerPrisma(),
  inbox = new InboxEventosPrisma(prisma), procesarCorreo, transporte } = {}) {
  let baseConectada = false;
  const correoConfig = config.correo ?? { modo: 'demo', maxIntentos: 3, ambiguedadDespuesMs: 60000 };
  let casoCorreo = procesarCorreo;
  if (!casoCorreo && correoConfig.modo === 'demo') casoCorreo = new ProcesarCorreoInvitacion({ modo: 'demo', logger });
  if (!casoCorreo) {
    const descifrador = new DescifradorCredencialJWE({ claves: correoConfig.clavesJwe });
    const constructorMensaje = new ConstructorCorreoInvitacion(correoConfig);
    const registro = new RegistroEntregaCorreoPrisma(prisma);
    const transporteFinal = correoConfig.modo === 'smtp-enabled'
      ? (transporte ?? new TransporteSMTP({ configuracion: correoConfig.smtp }))
      : undefined;
    casoCorreo = new ProcesarCorreoInvitacion({ modo: correoConfig.modo, descifrador, constructorMensaje,
      transporte: transporteFinal, registro, eventosResultado: new CrearEventosResultadoCorreo(),
      maxIntentos: correoConfig.maxIntentos, ambiguedadDespuesMs: correoConfig.ambiguedadDespuesMs, logger });
  }
  const procesador = new ProcesarSolicitudCorreo({ inbox, procesarCorreo: casoCorreo,
    duracionReclamoMs: config.inbox.duracionReclamoMs, logger });
  const consumidor = new ConsumidorSolicitudesCorreo({ ...config.amqp,
    procesar: (evento) => procesador.ejecutar(evento), logger, ...(conectar ? { conectar } : {}) });
  const app = crearAplicacion({ ...config, estaListo: () => baseConectada && consumidor.estaConectado() });
  const servidor = createServer(app);
  return { app, servidor, consumidor,
    async iniciar() {
      await prisma.$connect(); baseConectada = true;
      await new Promise((resolve, reject) => { servidor.once('error', reject); servidor.listen(config.port, () => { servidor.off('error', reject); resolve(); }); });
      await consumidor.iniciar();
      logger.info('Servicio de notificaciones iniciado', { port: servidor.address().port, service: config.serviceName, emailMode: correoConfig.modo });
      return servidor.address();
    },
    async detener() {
      await consumidor.detener();
      if (servidor.listening) await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
      baseConectada = false; await prisma.$disconnect(); logger.info('Servicio de notificaciones detenido');
    }
  };
}
