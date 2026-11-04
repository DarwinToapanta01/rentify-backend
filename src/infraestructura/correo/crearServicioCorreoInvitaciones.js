import { CorreoInvitacionesDesarrollo } from './CorreoInvitacionesDesarrollo.js';
import { CorreoInvitacionesSMTP } from './CorreoInvitacionesSMTP.js';

export function crearServicioCorreoInvitaciones() {
  const modo = process.env.CORREO_MODO ?? (process.env.NODE_ENV === 'production' ? 'smtp' : 'desarrollo');
  if (modo === 'smtp') return new CorreoInvitacionesSMTP();
  if (modo === 'desarrollo' && process.env.NODE_ENV !== 'production') return new CorreoInvitacionesDesarrollo();
  throw new Error('Configuración de correo inválida. Use CORREO_MODO=smtp en producción.');
}
