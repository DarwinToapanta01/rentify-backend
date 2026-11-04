import { PrismaClient } from '@prisma/client';
let instancia;
export function obtenerPrisma(){
  if (!instancia) instancia = new PrismaClient();
  return instancia;
}
