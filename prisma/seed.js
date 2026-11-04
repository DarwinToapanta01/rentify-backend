import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
try {
  // Datos ficticios para desarrollo. Nunca crear usuarios reales sin invitación/identidad.
  const arrendador = await prisma.usuario.upsert({
    where: { correo: 'arrendador.demo@example.com' },
    update: {},
    create: { id: '00000000-0000-4000-8000-000000000001', nombre: 'Ana', apellido: 'Ejemplo', correo: 'arrendador.demo@example.com', rol: 'ARRENDADOR' }
  });
  const arrendatario = await prisma.usuario.upsert({
    where: { correo: 'arrendatario.demo@example.com' },
    update: {},
    create: { id: '00000000-0000-4000-8000-000000000002', nombre: 'Luis', apellido: 'Ejemplo', correo: 'arrendatario.demo@example.com', rol: 'ARRENDATARIO' }
  });
  const existente = await prisma.propiedad.findFirst({ where: { arrendadorId: arrendador.id, nombre: 'Edificio Demo' } });
  if (!existente) {
    await prisma.propiedad.create({
      data: {
        arrendadorId: arrendador.id, nombre: 'Edificio Demo', direccion: 'Dirección ficticia', tipo: 'EDIFICIO',
        unidades: { create: [
          { codigo: 'H-101', tipo: 'HABITACION', canonBase: '200.00' },
          { codigo: 'H-102', tipo: 'HABITACION', canonBase: '200.00' },
          { codigo: 'O-201', tipo: 'OFICINA', canonBase: '350.00' }
        ] }
      }
    });
  }
  const unidades = await prisma.unidadArrendable.findMany({ where: { propiedad: { arrendadorId: arrendador.id, nombre: 'Edificio Demo' } } });
  const h101 = unidades.find((unidad) => unidad.codigo === 'H-101');
  const h102 = unidades.find((unidad) => unidad.codigo === 'H-102');

  // Fixtures académicos idempotentes. No actualizan cuotas PAGADAS existentes.
  const contratoPuntualidadId = '30000000-0000-4000-8000-000000000001';
  if (h101 && !await prisma.contrato.findUnique({ where: { id: contratoPuntualidadId } })) {
    await prisma.contrato.create({ data: {
      id: contratoPuntualidadId, unidadId: h101.id, arrendadorId: arrendador.id, inquilinoId: arrendatario.id,
      inicio: new Date('2026-01-01T00:00:00Z'), fin: new Date('2027-01-01T00:00:00Z'), canonMensual: '200.00',
      montoGarantia: '200.00', diaVencimiento: 10, estado: 'ACTIVO', versionTerminos: 'academica-v1', aceptadoEn: new Date('2025-12-20T00:00:00Z')
    } });
    await prisma.garantia.create({ data: { id: '40000000-0000-4000-8000-000000000001', contratoId: contratoPuntualidadId, importeRecibido: '200.00', medio: 'TRANSFERENCIA', referencia: 'GAR-DEMO', confirmadoEn: new Date('2025-12-20T00:00:00Z') } });
    for (const [indice, periodo] of ['2026-01', '2026-02', '2026-03'].entries()) {
      const cuotaId = `50000000-0000-4000-8000-${String(indice + 1).padStart(12, '0')}`;
      const pagoId = `60000000-0000-4000-8000-${String(indice + 1).padStart(12, '0')}`;
      const presentadoEn = new Date(`${periodo}-08T12:00:00Z`);
      await prisma.cuota.create({ data: { id: cuotaId, contratoId: contratoPuntualidadId, periodo, venceEn: new Date(`${periodo}-10T00:00:00Z`), canonBase: '200.00', estado: 'PAGADA', pagadaEn: presentadoEn } });
      await prisma.pago.create({ data: { id: pagoId, cuotaId, inquilinoId: arrendatario.id, medio: 'TRANSFERENCIA', importe: '200.00', referencia: `REF-${periodo}`, estado: 'APROBADO', fechaDeclarada: presentadoEn, presentadoEn, revisadoEn: presentadoEn } });
    }
  }

  const contratoDisponibilidadId = '30000000-0000-4000-8000-000000000002';
  const invitacionDisponibilidadId = '20000000-0000-4000-8000-000000000001';
  if (h102 && !await prisma.contrato.findUnique({ where: { id: contratoDisponibilidadId } })) {
    await prisma.contrato.create({ data: {
      id: contratoDisponibilidadId, unidadId: h102.id, arrendadorId: arrendador.id, inquilinoId: arrendatario.id,
      inicio: new Date('2026-01-01T00:00:00Z'), fin: new Date('2026-07-01T00:00:00Z'), canonMensual: '200.00',
      montoGarantia: '200.00', diaVencimiento: 10, estado: 'ACTIVO', versionTerminos: 'academica-v1', aceptadoEn: new Date('2025-12-20T00:00:00Z')
    } });
  }
  if (h102 && !await prisma.invitacion.findUnique({ where: { id: invitacionDisponibilidadId } })) {
    await prisma.invitacion.create({ data: {
      id: invitacionDisponibilidadId, unidadId: h102.id, arrendadorId: arrendador.id, destinatarioId: arrendatario.id,
      nombreDestinatario: 'Luis', apellidoDestinatario: 'Ejemplo', correo: arrendatario.correo,
      hashToken: 'hash-fixture-disponibilidad-v050', venceEn: new Date('2099-01-01T00:00:00Z'), estado: 'ACEPTADA', aceptadaEn: new Date('2025-12-20T00:00:00Z')
    } });
  }
  console.log('Datos preparados.', { arrendadorId: arrendador.id, arrendatarioId: arrendatario.id, contratoPuntualidadId, contratoDisponibilidadId, invitacionDisponibilidadId });
} finally {
  await prisma.$disconnect();
}
