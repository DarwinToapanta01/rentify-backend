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
  console.log('Datos de ejemplo preparados. Arrendador ID:', arrendador.id, 'Arrendatario ID:', arrendatario.id);
} finally {
  await prisma.$disconnect();
}
