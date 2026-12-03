import { PrismaClient } from './cliente-generado/index.js';

let instancia;

export function obtenerPrisma() {
  if (!instancia) instancia = new PrismaClient();
  return instancia;
}
