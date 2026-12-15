import { PrismaClient } from './cliente-generado/index.js';
let cliente;
export function obtenerPrisma() { cliente ??= new PrismaClient(); return cliente; }
