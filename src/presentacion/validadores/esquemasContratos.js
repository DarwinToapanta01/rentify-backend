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

const pagina = z.coerce.number().int().min(1).max(100000);
const limite = z.coerce.number().int().min(1).max(100);
const estadoContrato = z.enum(['BORRADOR', 'PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO', 'FINALIZADO', 'RECHAZADO', 'CANCELADO']);

export const listarContratosQuery = z.strictObject({
  relacion: z.enum(['TODOS', 'ARRENDADOR', 'ARRENDATARIO']).default('TODOS'),
  estado: estadoContrato.optional(),
  pagina: pagina.default(1),
  limite: limite.default(20),
  ordenar: z.enum(['creadoEn', 'inicio', 'fin']).default('creadoEn'),
  direccion: z.enum(['asc', 'desc']).default('desc')
});

export const listarCuotasQuery = z.strictObject({
  estado: z.enum(['PENDIENTE', 'EN_REVISION', 'VENCIDA', 'PAGADA']).optional(),
  periodoDesde: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  periodoHasta: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  pagina: pagina.optional(),
  limite: limite.optional()
}).refine((datos) => !datos.periodoDesde || !datos.periodoHasta || datos.periodoHasta >= datos.periodoDesde, {
  message: 'El período final debe ser igual o posterior al inicial.'
});

export const listarPagosQuery = z.strictObject({
  estado: z.enum(['PENDIENTE_APROBACION', 'APROBADO', 'RECHAZADO']).optional(),
  pagina: pagina.default(1),
  limite: limite.default(20)
});

export const listarCargosQuery = z.strictObject({
  estado: z.enum(['PENDIENTE', 'APROBADO', 'RECHAZADO']).optional(),
  pagina: pagina.default(1),
  limite: limite.default(20)
});

export const renovacionIdParams = z.strictObject({ renovacionId: uuid });
export const proponerRenovacionSchema = z.strictObject({
  inicio: fecha,
  fin: fecha,
  canonMensual: dinero,
  versionTerminos: z.string().trim().min(1).max(50).optional()
}).refine((datos) => datos.fin > datos.inicio, { message: 'La fecha final debe ser posterior al inicio.' });

export const situacionesContratoQuery = z.strictObject({
  relacion: z.enum(['TODOS', 'ARRENDADOR', 'ARRENDATARIO']).default('TODOS'),
  situacion: z.enum(['VIGENTE', 'PROXIMO_VENCER', 'PLAZO_TERMINADO', 'PENDIENTE_ENTREGA', 'RENOVACION_PENDIENTE']).optional(),
  dias: z.coerce.number().int().min(1).max(365).default(30)
});
