import express from 'express';
import helmet from 'helmet';
import { crearMiddlewareServicio } from '@rentify/service-auth';
import { exigirCapacidad, manejarError, validar } from './middlewares.js';
import { propiedadCrear, propiedadEditar, propiedadParams, unidadEditar, unidadParams, unidadesCrear } from '../validacion/esquemas.js';

const accion = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export function crearAplicacion({ casoUso, autenticar, serviceName, version, estaListo = () => true, contractServiceSecret }) {
  const app = express();
  app.disable('x-powered-by'); app.use(helmet()); app.use(express.json({ limit: '256kb' }));
  app.get('/health', (_req, res) => res.status(estaListo() ? 200 : 503).json({ status: estaListo() ? 'ok' : 'unavailable', service: serviceName, version }));
  app.get('/interno/v1/propietarios/:propietarioId/unidades/:unidadId/snapshot-contractual',
    crearMiddlewareServicio({ secret: contractServiceSecret }), accion(async (req, res) => {
      const unidad = await casoUso.obtenerUnidad(req.params.unidadId, req.params.propietarioId);
      const propiedad = await casoUso.obtener(unidad.propiedadId, req.params.propietarioId);
      res.set('Cache-Control', 'private, no-store').json({ datos: {
        propiedad: { direccion: propiedad.direccion, descripcion: propiedad.descripcion },
        unidad: { codigo: unidad.codigo, tipo: unidad.tipo, descripcion: unidad.descripcion }
      } });
    }));
  const proteger = [autenticar, exigirCapacidad('ARRENDADOR')];
  app.get('/api/v1/propiedades', ...proteger, accion(async (req, res) => res.json({ exito: true, datos: await casoUso.listar(req.usuario.id) })));
  app.post('/api/v1/propiedades', ...proteger, validar(propiedadCrear), accion(async (req, res) => res.status(201).json({ exito: true, datos: await casoUso.crear(req.datosValidados.body, req.usuario.id) })));
  app.get('/api/v1/propiedades/:id', ...proteger, validar(propiedadParams, 'params'), accion(async (req, res) => res.json({ exito: true, datos: await casoUso.obtener(req.params.id, req.usuario.id) })));
  app.patch('/api/v1/propiedades/:id', ...proteger, validar(propiedadParams, 'params'), validar(propiedadEditar), accion(async (req, res) => res.json({ exito: true, datos: await casoUso.editar(req.params.id, req.usuario.id, req.datosValidados.body) })));
  app.get('/api/v1/propiedades/:id/unidades', ...proteger, validar(propiedadParams, 'params'), accion(async (req, res) => res.json({ exito: true, datos: await casoUso.listarUnidades(req.params.id, req.usuario.id) })));
  app.post('/api/v1/propiedades/:id/unidades', ...proteger, validar(propiedadParams, 'params'), validar(unidadesCrear), accion(async (req, res) => res.status(201).json({ exito: true, datos: await casoUso.agregarUnidades(req.params.id, req.usuario.id, req.datosValidados.body.unidades) })));
  app.get('/api/v1/unidades/:unidadId', ...proteger, validar(unidadParams, 'params'), accion(async (req, res) => res.json({ exito: true, datos: await casoUso.obtenerUnidad(req.params.unidadId, req.usuario.id) })));
  app.patch('/api/v1/unidades/:unidadId', ...proteger, validar(unidadParams, 'params'), validar(unidadEditar), accion(async (req, res) => res.json({ exito: true, datos: await casoUso.editarUnidad(req.params.unidadId, req.usuario.id, req.datosValidados.body) })));
  app.use((_req, res) => res.status(404).json({ exito: false, codigo: 'RUTA_NO_ENCONTRADA', mensaje: 'Ruta no encontrada.' }));
  app.use(manejarError);
  return app;
}
