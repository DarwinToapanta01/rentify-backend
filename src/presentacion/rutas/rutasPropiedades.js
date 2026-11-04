import { Router } from 'express';
import { autenticar } from '../middlewares/autenticar.js';
import { autorizarRoles } from '../middlewares/autorizarRoles.js';
import { validar } from '../middlewares/validar.js';
import { propiedadCrear,propiedadEditar,unidadesCrear,unidadEditar,idParams,unidadParams,disponibilidadQuery } from '../validadores/esquemasPropiedades.js';
import * as c from '../controladores/ControladorPropiedades.js';

export function crearRutasPropiedades({ middlewareAutenticacion = autenticar } = {}) {
  const rutas = Router();
  rutas.use(middlewareAutenticacion, autorizarRoles('ARRENDADOR'));
  rutas.get('/propiedades',c.listarPropiedades);
  rutas.post('/propiedades',validar(propiedadCrear),c.crearPropiedad);
  rutas.get('/propiedades/:id',validar(idParams,'params'),c.obtenerPropiedad);
  rutas.patch('/propiedades/:id',validar(idParams,'params'),validar(propiedadEditar),c.editarPropiedad);
  rutas.get('/propiedades/:id/unidades',validar(idParams,'params'),c.listarUnidades);
  rutas.post('/propiedades/:id/unidades',validar(idParams,'params'),validar(unidadesCrear),c.agregarUnidades);
  rutas.get('/unidades/:unidadId',validar(unidadParams,'params'),c.obtenerUnidad);
  rutas.patch('/unidades/:unidadId',validar(unidadParams,'params'),validar(unidadEditar),c.editarUnidad);
  rutas.get('/unidades/:unidadId/disponibilidad',validar(unidadParams,'params'),validar(disponibilidadQuery,'query'),c.consultarDisponibilidad);
  return rutas;
}

export const rutasPropiedades = crearRutasPropiedades();
