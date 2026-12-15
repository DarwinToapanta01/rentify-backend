import { cargarConfiguracionPublicadorResultados } from './composicion/configuracionPublicadorResultados.js';
import { crearPublicadorResultados } from './composicion/crearPublicadorResultados.js';

const config = cargarConfiguracionPublicadorResultados();
if (!config.enabled) {
  console.info('Publicador de resultados desactivado');
} else {
  const { publicador, prisma } = crearPublicadorResultados(config);
  let apagando = false;
  const apagar = async (signal) => {
    if (apagando) return;
    apagando = true;
    console.info('Apagado del publicador solicitado', { signal });
    await publicador.detener();
    await prisma.$disconnect();
  };
  process.once('SIGINT', () => void apagar('SIGINT'));
  process.once('SIGTERM', () => void apagar('SIGTERM'));
  try {
    await prisma.$connect();
    await publicador.ejecutar();
  } catch (error) {
    console.error('El publicador de resultados se detuvo', { message: error.message });
    await publicador.detener().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    process.exitCode = 1;
  }
}
