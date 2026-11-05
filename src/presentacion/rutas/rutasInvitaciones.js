import { Router } from 'express';
import { autorizarRoles } from '../middlewares/autorizarRoles.js';
import { validar } from '../middlewares/validar.js';
import { crearInvitacionSchema, invitacionIdParams, responderInvitacionSchema } from '../validadores/esquemasInvitaciones.js';

export function crearRutasInvitaciones({ middlewareAutenticacion, controlador }) {
  const rutas = Router();
  const autenticar = [middlewareAutenticacion];
  rutas.post('/invitaciones', ...autenticar, autorizarRoles('ARRENDADOR'), validar(crearInvitacionSchema), controlador.crear);
  rutas.get('/invitaciones', ...autenticar, autorizarRoles('ARRENDADOR'), controlador.listarArrendador);
  rutas.get('/invitaciones/mias', ...autenticar, autorizarRoles('ARRENDATARIO'), controlador.listarArrendatario);
  rutas.post('/invitaciones/aceptar', ...autenticar, autorizarRoles('ARRENDATARIO'), validar(responderInvitacionSchema), controlador.aceptar);
  rutas.post('/invitaciones/rechazar', ...autenticar, autorizarRoles('ARRENDATARIO'), validar(responderInvitacionSchema), controlador.rechazar);
  rutas.post('/invitaciones/:id/cancelar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(invitacionIdParams, 'params'), controlador.cancelar);
  rutas.post('/invitaciones/:id/reenviar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(invitacionIdParams, 'params'), controlador.reenviar);
  return rutas;
}
