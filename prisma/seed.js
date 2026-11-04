import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
try {
  // Datos ficticios para desarrollo. Nunca crear usuarios reales sin invitación/identidad.
  const arrendador = await prisma.usuario.upsert({
    where: { correo: 'arrendador.demo@example.com' },
    update: {},
    create: { nombre: 'Ana', apellido: 'Ejemplo', correo: 'arrendador.demo@example.com', rol: 'ARRENDADOR' }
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
  console.log('Datos de ejemplo preparados.');
} finally {
  await prisma.$disconnect();
}
