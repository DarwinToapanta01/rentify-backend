import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../../src/infraestructura/cliente-generado/index.js';
import { GestionarDocumentos } from '../../src/aplicacion/GestionarDocumentos.js';
import { GestionarArrendamientos } from '../../src/aplicacion/GestionarArrendamientos.js';

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/i);
const prisma = new PrismaClient();
const gestion = new GestionarArrendamientos({ prisma });
const snapshots = { obtener: async contrato => ({ contrato,
  arrendador: { nombre: 'Ana', apellido: 'Prueba', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-A' },
  arrendatario: { nombre: 'Luis', apellido: 'Prueba', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-B' },
  propiedad: { direccion: 'Calle de prueba', descripcion: 'Casa' }, unidad: { codigo: 'A-1', tipo: 'CASA_COMPLETA' }
}) };
const documentos = new GestionarDocumentos({ prisma, snapshots });
const casos = [];
try {
  for (let i = 0; i < 2; i++) {
    const arr = { id: randomUUID(), capacidades: ['ARRENDADOR'], identidadExterna: 'auth0|browser-arr-' + randomUUID() };
    const inq = { id: randomUUID(), capacidades: ['ARRENDATARIO'], identidadExterna: 'auth0|browser-inq-' + randomUUID() };
    const unidadId = randomUUID();
    const invitacion = await prisma.invitacion.create({ data: { arrendadorId: arr.id, inquilinoId: inq.id, unidadId, estado: 'ACEPTADA', venceEn: new Date(Date.now() + 86400000) } });
    const contrato = await prisma.contrato.create({ data: { invitacionId: invitacion.id, arrendadorId: arr.id, inquilinoId: inq.id, unidadId, inicio: new Date('2027-01-01'), fin: new Date('2027-12-31'), canonMensual: '250', montoGarantia: '100', diaVencimiento: 5 } });
    if (process.argv.includes('--sync') && i === 1) {
      await prisma.contrato.update({ where: { id: contrato.id }, data: { estado: 'ACTIVO', ocupacion: { create: { unidadId } } } });
    }
    const original = process.argv.includes('--sync') ? null : await documentos.generar(await gestion.obtenerContrato(contrato.id, arr), arr);
    casos.push({ arr, inq, contratoId: contrato.id, original });
  }
  console.log(JSON.stringify(casos));
} finally { await prisma.$disconnect(); }
