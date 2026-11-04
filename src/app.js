import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rutasSalud } from './presentacion/rutas/rutasSalud.js';
import { manejadorErrores } from './presentacion/middlewares/manejadorErrores.js';

export function crearAplicacion() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? 'http://localhost:5173' }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/v1/salud', rutasSalud);
  app.use((req, res) => res.status(404).json({ exito: false, codigo: 'RUTA_NO_ENCONTRADA', mensaje: 'La ruta no existe.' }));
  app.use(manejadorErrores);
  return app;
}
