import { Router } from 'express';
import { autenticar } from '../middlewares/autenticar.js';
import { autorizarRoles } from '../middlewares/autorizarRoles.js';
import { validar } from '../middlewares/validar.js';
import { propiedadCrear,propiedadEditar,unidadesCrear,unidadEditar,idParams,unidadParams,disponibilidadQuery } from '../validadores/esquemasPropiedades.js';
import * as c from '../controladores/ControladorPropiedades.js';

export function crearRutasPropiedades({ middlewareAutenticacion = autenticar, controlador = c } = {}) {
  const rutas = Router();
  const proteger = [middlewareAutenticacion, autorizarRoles('ARRENDADOR')];
  rutas.get('/propiedades', ...proteger, controlador.listarPropiedades);
  rutas.post('/propiedades', ...proteger, validar(propiedadCrear), controlador.crearPropiedad);
  rutas.get('/propiedades/:id', ...proteger, validar(idParams,'params'), controlador.obtenerPropiedad);
  rutas.patch('/propiedades/:id', ...proteger, validar(idParams,'params'), validar(propiedadEditar), controlador.editarPropiedad);
  rutas.get('/propiedades/:id/unidades', ...proteger, validar(idParams,'params'), controlador.listarUnidades);
  rutas.post('/propiedades/:id/unidades', ...proteger, validar(idParams,'params'), validar(unidadesCrear), controlador.agregarUnidades);
  rutas.get('/unidades/:unidadId', ...proteger, validar(unidadParams,'params'), controlador.obtenerUnidad);
  rutas.patch('/unidades/:unidadId', ...proteger, validar(unidadParams,'params'), validar(unidadEditar), controlador.editarUnidad);
  rutas.get('/unidades/:unidadId/disponibilidad', ...proteger, validar(unidadParams,'params'), validar(disponibilidadQuery,'query'), controlador.consultarDisponibilidad);
  return rutas;
}

export const rutasPropiedades = crearRutasPropiedades();
