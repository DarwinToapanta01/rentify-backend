import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rutasSalud } from './presentacion/rutas/rutasSalud.js';
import { crearRutasPropiedades } from './presentacion/rutas/rutasPropiedades.js';
import { crearRutasUsuarios } from './presentacion/rutas/rutasUsuarios.js';
import { crearRutasInvitaciones } from './presentacion/rutas/rutasInvitaciones.js';
import { crearRutasContratos } from './presentacion/rutas/rutasContratos.js';
import { manejadorErrores } from './presentacion/middlewares/manejadorErrores.js';
import { crearDependencias } from './composicion/crearDependencias.js';

export function crearAplicacion(dependencias = crearDependencias()) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? 'http://localhost:5173' }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/v1/salud', rutasSalud);
  app.use('/api/v1', crearRutasUsuarios({
    middlewareAutenticacion: dependencias.middlewareAutenticacion,
    middlewareIdentidadAuth0: dependencias.middlewareIdentidadAuth0,
    controlador: dependencias.controladores.usuarios
  }));
  app.use('/api/v1', crearRutasPropiedades({ middlewareAutenticacion: dependencias.middlewareAutenticacion, controlador: dependencias.controladores.propiedades }));
  app.use('/api/v1', crearRutasInvitaciones({ middlewareAutenticacion: dependencias.middlewareAutenticacion, controlador: dependencias.controladores.invitaciones }));
  app.use('/api/v1', crearRutasContratos({ middlewareAutenticacion: dependencias.middlewareAutenticacion, controlador: dependencias.controladores.contratos }));
  app.use((req, res) => res.status(404).json({ exito: false, codigo: 'RUTA_NO_ENCONTRADA', mensaje: 'La ruta no existe.' }));
  app.use(manejadorErrores);
  return app;
}
