import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { GestionarContratos } from '../../src/aplicacion/casos-uso/GestionarContratos.js';
import { GestionarCuotasPagos } from '../../src/aplicacion/casos-uso/GestionarCuotasPagos.js';
import { GestionarLiquidacionGarantia } from '../../src/aplicacion/casos-uso/GestionarLiquidacionGarantia.js';
import { RepositorioContratosPrisma } from '../../src/infraestructura/repositorios/RepositorioContratosPrisma.js';

test('Cinco reglas DDD persisten y protegen el flujo académico completo', async () => {
  const prisma = new PrismaClient();
  const sufijo = randomUUID();
  const ids = { arrendador: randomUUID(), inquilino: randomUUID(), intruso: randomUUID(), propiedad: randomUUID(), unidad: randomUUID() };
  const invitaciones = [randomUUID(), randomUUID()];
  const repositorio = new RepositorioContratosPrisma(prisma);
  let contratoId;
  try {
    await prisma.usuario.createMany({ data: [
      { id: ids.arrendador, nombre: 'Ana', apellido: 'DDD', correo: `ana-${sufijo}@example.com`, rol: 'ARRENDADOR' },
      { id: ids.inquilino, nombre: 'Luis', apellido: 'DDD', correo: `luis-${sufijo}@example.com`, rol: 'ARRENDATARIO' },
      { id: ids.intruso, nombre: 'Otro', apellido: 'Dueño', correo: `otro-${sufijo}@example.com`, rol: 'ARRENDADOR' }
    ] });
    await prisma.propiedad.create({ data: { id: ids.propiedad, arrendadorId: ids.arrendador, nombre: 'Edificio DDD', tipo: 'EDIFICIO', direccion: 'Prueba' } });
    await prisma.unidadArrendable.create({ data: { id: ids.unidad, propiedadId: ids.propiedad, codigo: 'DDD-1', tipo: 'DEPARTAMENTO', canonBase: '200.00' } });
    for (const [indice, id] of invitaciones.entries()) {
      await prisma.invitacion.create({ data: {
        id, unidadId: ids.unidad, arrendadorId: ids.arrendador, destinatarioId: ids.inquilino,
        nombreDestinatario: 'Luis', apellidoDestinatario: 'DDD', correo: `luis-${sufijo}@example.com`,
        hashToken: `hash-${indice}-${sufijo}`, venceEn: new Date('2027-01-01T00:00:00Z'), estado: 'ACEPTADA', aceptadaEn: new Date('2026-11-01T00:00:00Z')
      } });
    }

    const datosContrato = { inicio: '2026-01-01', fin: '2026-07-01', canonMensual: '200.00', montoGarantia: '200.00', diaVencimiento: 10, versionTerminos: 'academica-v1' };
    const crear = (invitacionId) => new GestionarContratos({ repositorio }).crear({ ...datosContrato, invitacionId }, ids.arrendador);
    await assert.rejects(() => new GestionarContratos({ repositorio }).crear({ ...datosContrato, invitacionId: invitaciones[0] }, ids.intruso), { codigo: 'INVITACION_NO_ACEPTADA' });

    const concurrentes = await Promise.allSettled(invitaciones.map(crear));
    assert.equal(concurrentes.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(concurrentes.find((r) => r.status === 'rejected').reason.codigo, 'UNIDAD_NO_DISPONIBLE');
    const contrato = concurrentes.find((r) => r.status === 'fulfilled').value;
    contratoId = contrato.id;

    const contratos = new GestionarContratos({ repositorio, reloj: () => new Date('2025-12-20T00:00:00Z') });
    await contratos.aceptarCondiciones(contratoId, ids.inquilino);
    await assert.rejects(() => contratos.activar(contratoId, ids.arrendador), { codigo: 'GARANTIA_NO_CONFIRMADA' });
    await contratos.registrarGarantia(contratoId, ids.inquilino, { importe: '200.00', medio: 'TRANSFERENCIA', referencia: 'GAR-001' });
    await contratos.confirmarGarantia(contratoId, ids.arrendador);
    assert.equal((await contratos.activar(contratoId, ids.arrendador)).estado, 'ACTIVO');

    const generar = () => new GestionarCuotasPagos({ repositorio, reloj: () => new Date('2026-01-01T00:00:00Z') }).generarSiguiente(contratoId, ids.arrendador);
    const pagar = async (cuota, fecha, importe = '200.00') => {
      const caso = new GestionarCuotasPagos({ repositorio, reloj: () => new Date(fecha) });
      const pago = await caso.registrarPago(cuota.id, ids.inquilino, { importe, medio: 'TRANSFERENCIA', referencia: `REF-${cuota.periodo}` });
      return new GestionarCuotasPagos({ repositorio, reloj: () => new Date(new Date(fecha).getTime() + 5 * 86400000) }).aprobarPago(pago.id, ids.arrendador);
    };

    const enero = await generar(); await pagar(enero, '2026-01-08T12:00:00Z');
    const febrero = await generar(); await pagar(febrero, '2026-02-08T12:00:00Z');
    const marzo = await generar(); await pagar(marzo, '2026-03-08T12:00:00Z');
    const abril = await generar();
    assert.equal(abril.descuento.toString(), '10');
    const mayo = await generar();
    assert.equal(mayo.descuento.toString(), '0');

    const pagoMayo = await pagar(mayo, '2026-05-15T12:00:00Z', '210.00');
    assert.equal(pagoMayo.cuota.moraConfirmada.toString(), '10');
    assert.equal(new Date(pagoMayo.cuota.pagadaEn).toISOString().slice(0, 10), '2026-05-15');

    const cuotas = new GestionarCuotasPagos({ repositorio });
    await assert.rejects(() => cuotas.modificarCanon(enero.id, ids.arrendador, '300.00'), { codigo: 'CUOTA_PAGADA_INMUTABLE' });
    await assert.rejects(() => prisma.cuota.update({ where: { id: enero.id }, data: { canonBase: '300.00' } }), /CUOTA_PAGADA_INMUTABLE/);

    const liquidacion = new GestionarLiquidacionGarantia({ repositorio, reloj: () => new Date('2026-07-02T00:00:00Z') });
    const cargoAprobado = await liquidacion.registrarCargo(contratoId, ids.arrendador, { descripcion: 'Daño documentado', importe: '50.00' });
    await liquidacion.registrarCargo(contratoId, ids.arrendador, { descripcion: 'Cargo no aprobado', importe: '80.00' });
    await liquidacion.aprobarCargo(cargoAprobado.id, ids.arrendador);
    await contratos.finalizar(contratoId, ids.arrendador);
    const primera = await liquidacion.liquidar(contratoId, ids.arrendador);
    const segunda = await liquidacion.liquidar(contratoId, ids.arrendador);
    assert.equal(primera.id, segunda.id);
    assert.equal(primera.montoCargos.toString(), '50');
    assert.equal(primera.montoDevolucion.toString(), '150');
    assert.equal(primera.saldoPendiente.toString(), '0');
  } finally {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('ALTER TABLE "Cuota" DISABLE TRIGGER "Cuota_pagada_inmutable_delete"');
      if (contratoId) {
        const garantia = await tx.garantia.findUnique({ where: { contratoId } });
        if (garantia) await tx.liquidacionGarantia.deleteMany({ where: { garantiaId: garantia.id } });
        await tx.cargoMantenimiento.deleteMany({ where: { contratoId } });
        await tx.pago.deleteMany({ where: { cuota: { contratoId } } });
        await tx.cuota.deleteMany({ where: { contratoId } });
        await tx.garantia.deleteMany({ where: { contratoId } });
      }
      await tx.invitacion.updateMany({ where: { id: { in: invitaciones } }, data: { contratoId: null } });
      if (contratoId) await tx.contrato.deleteMany({ where: { id: contratoId } });
      await tx.invitacion.deleteMany({ where: { id: { in: invitaciones } } });
      await tx.unidadArrendable.deleteMany({ where: { id: ids.unidad } });
      await tx.propiedad.deleteMany({ where: { id: ids.propiedad } });
      await tx.usuario.deleteMany({ where: { id: { in: [ids.arrendador, ids.inquilino, ids.intruso] } } });
      await tx.$executeRawUnsafe('ALTER TABLE "Cuota" ENABLE TRIGGER "Cuota_pagada_inmutable_delete"');
    }).catch(() => {});
    await prisma.$disconnect();
  }
});
