import 'dotenv/config';
import { cargarConfiguracionOutbox } from './composicion/configuracionOutbox.js';
import { crearPublicadorOutbox } from './composicion/crearPublicadorOutbox.js';

const { publicador, prisma } = crearPublicadorOutbox(cargarConfiguracionOutbox());
let apagando = false;

async function apagar(signal) {
  if (apagando) return;
  apagando = true;
  console.info('Apagado ordenado del publicador Outbox solicitado', { signal });
  await publicador.detener();
}

process.once('SIGINT', () => void apagar('SIGINT'));
process.once('SIGTERM', () => void apagar('SIGTERM'));

try {
  console.info('Publicador Outbox iniciado');
  await publicador.ejecutar();
} catch {
  console.error('El publicador Outbox terminó por un error no recuperable');
  process.exitCode = 1;
} finally {
  await publicador.detener();
  await prisma.$disconnect();
}
