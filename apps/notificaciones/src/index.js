import { cargarConfiguracion } from './composicion/configuracion.js';
import { crearServicio } from './composicion/crearServicio.js';

const servicio = crearServicio(cargarConfiguracion());
let apagando = false;

async function apagar(signal) {
  if (apagando) return;
  apagando = true;
  console.info('Apagado ordenado solicitado', { signal });
  try {
    await servicio.detener();
    process.exitCode = 0;
  } catch (error) {
    console.error('Falló el apagado ordenado', { message: error.message });
    process.exitCode = 1;
  }
}

process.once('SIGINT', () => void apagar('SIGINT'));
process.once('SIGTERM', () => void apagar('SIGTERM'));

try {
  await servicio.iniciar();
} catch (error) {
  console.error('No fue posible iniciar el servicio', { message: error.message });
  await servicio.detener();
  process.exitCode = 1;
}
