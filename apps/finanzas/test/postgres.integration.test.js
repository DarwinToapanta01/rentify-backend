import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '../src/infraestructura/cliente-generado/index.js';
import { GestionarFinanzas } from '../src/aplicacion/GestionarFinanzas.js';

const url = process.env.TEST_FINANCE_DATABASE_URL;
test('PostgreSQL preserva RN-01, RN-03 y RN-05', { skip: !url }, async () => {
  assert.match(url, /test/i);
  const prisma = new PrismaClient({ datasources: { db: { url } } }), id = randomUUID(), arr = randomUUID(), inq = randomUUID();
  const remoto = { id, arrendadorId: arr, inquilinoId: inq, inicio: '2027-01-01T00:00:00.000Z', fin: '2028-01-01T00:00:00.000Z', canonMensual: '200.00', montoGarantia: '200.00', diaVencimiento: 10, estado: 'ACTIVO' };
  const gestion = new GestionarFinanzas({ prisma, arrendamientos: { contrato: async () => remoto }, reloj: () => new Date('2027-05-20T00:00:00Z') });
  const ai = { id: arr, capacidades: ['ARRENDADOR'] }, ii = { id: inq, capacidades: ['ARRENDATARIO'] };
  await gestion.contrato(id, ai);
  for (const [periodo, vence, presentado] of [['2027-01','2027-01-10','2027-01-08'],['2027-02','2027-02-10','2027-02-07'],['2027-03','2027-03-10','2027-03-08']]) {
    const cuota = await prisma.cuota.create({ data: { contratoId: id, periodo, venceEn: new Date(vence), canonBase: '200.00', estado: 'PAGADA', pagadaEn: new Date(presentado) } });
    await prisma.pago.create({ data: { cuotaId: cuota.id, inquilinoId: inq, importe: '200.00', medio: 'EFECTIVO', estado: 'APROBADO', presentadoEn: new Date(presentado) } });
  }
  const cuarta = await gestion.generarCuota(id, { periodo: '2027-04' }, ai); assert.equal(cuarta.descuento, '10.00');
  const pagada = await prisma.cuota.findFirst({ where: { contratoId: id, periodo: '2027-01' } });
  await assert.rejects(() => prisma.cuota.update({ where: { id: pagada.id }, data: { canonBase: '999.00' } }));
  await gestion.registrarGarantia(id, { importe: '200.00', medio: 'EFECTIVO' }, ii); await gestion.confirmarGarantia(id, ai);
  const cargo = await gestion.registrarCargo(id, { descripcion: 'Daño sintético', importe: '50.00' }, ai); await gestion.aprobarCargo(cargo.id, ai);
  const primera = await gestion.liquidarGarantia(id, ai), segunda = await gestion.liquidarGarantia(id, ai);
  assert.equal(primera.id, segunda.id); assert.equal(primera.devolucion, '150.00');
  await prisma.$disconnect();
});
