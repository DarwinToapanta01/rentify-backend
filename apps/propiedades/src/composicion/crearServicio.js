import { createServer } from 'node:http';
import { crearMiddlewareContextoInterno } from '@rentify/service-auth';
import { GestionarPropiedades } from '../aplicacion/casos-uso/GestionarPropiedades.js';
import { obtenerPrisma } from '../infraestructura/persistencia/clientePrisma.js';
import { RepositorioPropiedadesPrisma } from '../infraestructura/persistencia/RepositorioPropiedadesPrisma.js';
import { crearAplicacion } from '../presentacion/http/crearAplicacion.js';

export function crearServicio(config, { prisma = obtenerPrisma(), repositorio = new RepositorioPropiedadesPrisma(prisma),
  autenticar = crearMiddlewareContextoInterno(config.identity), logger = console } = {}) {
  let conectado = false;
  const casoUso = new GestionarPropiedades(repositorio);
  const app = crearAplicacion({ casoUso, autenticar, serviceName: config.serviceName, version: config.version,
    contractServiceSecret: config.contractServiceSecret, estaListo: () => conectado });
  const servidor = createServer(app);
  return { app, servidor,
    async iniciar() {
      await prisma.$connect(); conectado = true;
      await new Promise((resolve, reject) => { servidor.once('error', reject); servidor.listen(config.port, () => { servidor.off('error', reject); resolve(); }); });
      logger.info('Servicio de propiedades iniciado', { port: servidor.address().port, service: config.serviceName });
      return servidor.address();
    },
    async detener() {
      if (servidor.listening) await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
      conectado = false; await prisma.$disconnect(); logger.info('Servicio de propiedades detenido');
    }
  };
}
