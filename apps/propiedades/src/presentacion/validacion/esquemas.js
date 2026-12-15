import { z } from 'zod';
const texto = (maximo) => z.string().trim().min(1).max(maximo);
const descripcion = z.string().trim().max(2000).nullable().optional();
const baseUnidad = { codigo: texto(20), tipo: z.enum(['HABITACION', 'DEPARTAMENTO', 'OFICINA', 'LOCAL', 'CASA_COMPLETA']),
  piso: z.string().trim().max(30).nullable().optional(), descripcion,
  canonBase: z.union([z.string(), z.number()]), habilitada: z.boolean().optional() };
export const propiedadCrear = z.strictObject({ nombre: texto(120),
  tipo: z.enum(['EDIFICIO', 'CASA', 'COMPLEJO_COMERCIAL', 'OTRO']), direccion: texto(250), descripcion });
export const propiedadEditar = propiedadCrear.partial().refine((valor) => Object.keys(valor).length > 0);
export const unidadesCrear = z.strictObject({ unidades: z.array(z.strictObject(baseUnidad)).min(1).max(100) });
export const unidadEditar = z.strictObject(baseUnidad).partial().refine((valor) => Object.keys(valor).length > 0);
export const propiedadParams = z.strictObject({ id: z.uuid() });
export const unidadParams = z.strictObject({ unidadId: z.uuid() });
