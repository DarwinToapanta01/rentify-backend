import 'dotenv/config';
import { obtenerPrisma } from '../src/infraestructura/persistencia/clientePrisma.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Este script no puede ejecutarse con NODE_ENV=production.');
}

const argumentos = Object.fromEntries(process.argv.slice(2).map((argumento) => {
  const [clave, ...valor] = argumento.replace(/^--/, '').split('=');
  return [clave, valor.join('=')];
}));

if (!argumentos.correo || !argumentos.identidad) {
  throw new Error('Uso: npm run usuario:vincular -- --correo=usuario@example.com --identidad=auth0|identificador');
}

const prisma = obtenerPrisma();
try {
  const usuario = await prisma.usuario.update({
    where: { correo: argumentos.correo.trim().toLowerCase() },
    data: { identidadExterna: argumentos.identidad.trim() },
    select: { id: true, correo: true, identidadExterna: true, rol: true }
  });
  console.log('Identidad vinculada:', usuario);
} finally {
  await prisma.$disconnect();
}
