import { Router } from 'express';
import { controladorInvitaciones } from '../controladores/ControladorInvitaciones.js';
import { autenticar } from '../middlewares/autenticar.js';
import { autorizarRoles } from '../middlewares/autorizarRoles.js';
import { validar } from '../middlewares/validar.js';
import { crearInvitacionSchema, invitacionIdParams, responderInvitacionSchema } from '../validadores/esquemasInvitaciones.js';

export function crearRutasInvitaciones({ middlewareAutenticacion = autenticar, controlador = controladorInvitaciones } = {}) {
  const rutas = Router();
  rutas.use(middlewareAutenticacion);
  rutas.post('/invitaciones', autorizarRoles('ARRENDADOR'), validar(crearInvitacionSchema), controlador.crear);
  rutas.get('/invitaciones', autorizarRoles('ARRENDADOR'), controlador.listarArrendador);
  rutas.get('/invitaciones/mias', autorizarRoles('ARRENDATARIO'), controlador.listarArrendatario);
  rutas.post('/invitaciones/aceptar', autorizarRoles('ARRENDATARIO'), validar(responderInvitacionSchema), controlador.aceptar);
  rutas.post('/invitaciones/rechazar', autorizarRoles('ARRENDATARIO'), validar(responderInvitacionSchema), controlador.rechazar);
  rutas.post('/invitaciones/:id/cancelar', autorizarRoles('ARRENDADOR'), validar(invitacionIdParams, 'params'), controlador.cancelar);
  rutas.post('/invitaciones/:id/reenviar', autorizarRoles('ARRENDADOR'), validar(invitacionIdParams, 'params'), controlador.reenviar);
  return rutas;
}

export const rutasInvitaciones = crearRutasInvitaciones();
