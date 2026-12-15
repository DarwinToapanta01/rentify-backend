import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/infraestructura/cliente-generado/index.js';
import { GestionarArrendamientos } from '../src/aplicacion/GestionarArrendamientos.js';

const url = process.env.TEST_LEASES_DATABASE_URL;
test('PostgreSQL impide contratos concurrentes incompatibles por RN-04', { skip: !url }, async () => {
  assert.match(url, /test/i);
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const arr = randomUUID(), inq = randomUUID(), unidad = randomUUID();
  const gestion = new GestionarArrendamientos({ prisma, propiedades: { get: async () => ({ id: unidad }) }, finanzas: { get: async () => ({ confirmadoEn: new Date().toISOString() }) } });
  const identidad = { id: arr, capacidades: ['ARRENDADOR'], identidadExterna: 'auth0|arr' };
  const primera = await gestion.crearInvitacion({ unidadId: unidad, inquilinoId: inq }, identidad);
  await gestion.responderInvitacion(primera.id, 'ACEPTADA', { id: inq, capacidades: ['ARRENDATARIO'] });
  const contrato = await gestion.crearContrato({ invitacionId: primera.id, inicio: '2027-01-01', fin: '2027-12-31', canonMensual: '200.00', montoGarantia: '200.00', diaVencimiento: 5 }, identidad);
  assert.equal(contrato.unidadId, unidad);
  const segunda = await prisma.invitacion.create({ data: { unidadId: unidad, arrendadorId: arr, inquilinoId: randomUUID(), estado: 'ACEPTADA', venceEn: new Date(Date.now() + 86400000) } });
  await assert.rejects(() => gestion.crearContrato({ invitacionId: segunda.id, inicio: '2027-06-01', fin: '2028-01-01', canonMensual: '220.00', montoGarantia: '220.00', diaVencimiento: 5 }, identidad), (error) => error.codigo === 'PERIODO_NO_DISPONIBLE');
  await prisma.$disconnect();
});
