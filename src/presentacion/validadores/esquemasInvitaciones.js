import { z } from 'zod';

const uuid = z.uuid();
const texto = (maximo) => z.string().trim().min(1).max(maximo);

export const crearInvitacionSchema = z.strictObject({
  unidadId: uuid,
  nombreDestinatario: texto(100),
  apellidoDestinatario: texto(100),
  correo: z.email().max(254).transform((valor) => valor.trim().toLowerCase()),
  celular: z.string().trim().min(7).max(30).nullable().optional()
});

export const responderInvitacionSchema = z.strictObject({
  token: z.string().min(32).max(512)
});

export const invitacionIdParams = z.strictObject({ id: uuid });
