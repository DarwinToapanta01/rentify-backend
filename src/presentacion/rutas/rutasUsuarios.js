import { Router } from 'express';
import { validar } from '../middlewares/validar.js';
import { actualizarPerfilSchema, registrarUsuarioSchema } from '../validadores/esquemasUsuarios.js';

export function crearRutasUsuarios({ middlewareAutenticacion, middlewareIdentidadAuth0, controlador }) {
  const rutas = Router();
  rutas.post('/usuarios/registro', middlewareIdentidadAuth0, validar(registrarUsuarioSchema), controlador.registrar);
  rutas.get('/usuarios/me', middlewareAutenticacion, controlador.obtenerActual);
  rutas.patch('/usuarios/me', middlewareAutenticacion, validar(actualizarPerfilSchema), controlador.actualizarActual);
  return rutas;
}
