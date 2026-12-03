import { IntegracionOutboxInvitaciones } from '../aplicacion/outbox/IntegracionOutboxInvitaciones.js';
import { RegistroOutboxPrisma } from '../infraestructura/outbox/RegistroOutboxPrisma.js';
import { CifradorCredencialInvitacionJWE } from '../infraestructura/seguridad/CifradorCredencialInvitacionJWE.js';

export function estaHabilitadaIntegracionOutboxInvitaciones(env = process.env) {
  const valor = env.INVITATIONS_OUTBOX_SHADOW_ENABLED ?? 'false';
  if (!['true', 'false'].includes(valor)) throw new Error('INVITATIONS_OUTBOX_SHADOW_ENABLED_DEBE_SER_BOOLEANO');
  return valor === 'true';
}

export function crearIntegracionOutboxInvitaciones({ prisma, env = process.env }) {
  if (!estaHabilitadaIntegracionOutboxInvitaciones(env)) return null;
  return new IntegracionOutboxInvitaciones({
    registroOutbox: new RegistroOutboxPrisma(prisma),
    cifrador: new CifradorCredencialInvitacionJWE({
      claveBase64Url: env.INVITATIONS_JWE_KEY_BASE64URL,
      keyId: env.INVITATIONS_JWE_KEY_ID
    })
  });
}
