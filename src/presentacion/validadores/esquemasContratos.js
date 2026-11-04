import { z } from 'zod';

const uuid = z.uuid();
const dinero = z.string().regex(/^(0|[1-9]\d*)(\.\d{1,2})?$/, 'Use un importe decimal como cadena.');
const fecha = z.iso.date();

export const contratoIdParams = z.strictObject({ id: uuid });
export const crearContratoSchema = z.strictObject({
  invitacionId: uuid,
  inicio: fecha,
  fin: fecha,
  canonMensual: dinero,
  montoGarantia: dinero,
  diaVencimiento: z.int().min(1).max(28),
  versionTerminos: z.string().trim().min(1).max(50).optional()
}).refine((datos) => datos.fin > datos.inicio, { message: 'La fecha final debe ser posterior al inicio.' });

export const registrarGarantiaSchema = z.strictObject({
  importe: dinero,
  medio: z.enum(['EFECTIVO', 'TRANSFERENCIA']),
  referencia: z.string().trim().min(1).max(100).nullable().optional()
});

export const registrarPagoSchema = registrarGarantiaSchema;
export const rechazarPagoSchema = z.strictObject({ observacion: z.string().trim().min(1).max(500).optional() });
export const modificarCuotaSchema = z.strictObject({ canonBase: dinero });
export const registrarCargoSchema = z.strictObject({ descripcion: z.string().trim().min(3).max(500), importe: dinero });
