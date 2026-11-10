import { z } from 'zod';

const nombre = z.string().trim().min(1).max(100);
const celular = z.string().trim().min(7).max(30).nullable();

export const registrarUsuarioSchema = z.strictObject({
  nombre: nombre.optional(),
  apellido: nombre.optional(),
  celular: celular.optional()
});

export const actualizarPerfilSchema = z.strictObject({
  nombre: nombre.optional(),
  apellido: nombre.optional(),
  celular: celular.optional()
}).refine((datos) => Object.keys(datos).length > 0, { message: 'Indique por lo menos un campo.' });
