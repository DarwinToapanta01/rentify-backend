import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularBackoff, PublicarEventosOutbox } from '../../src/aplicacion/outbox/PublicarEventosOutbox.js';
import { configPublicador, loggerSilencioso, registroReclamado } from './fixtures.js';

function ejecutarUnaVez({ registro = registroReclamado(), publicar = async () => {}, config = configPublicador } = {}) {
  const llamadas = { publicado: [], reprogramado: [], fallido: [] };
  let publicador;
  let reclamos = 0;
  const repositorio = {
    async reclamarLote() {
      reclamos += 1;
      if (reclamos === 1) return [registro];
      publicador.deteniendo = true;
      return [];
    },
    async marcarPublicado(...args) { llamadas.publicado.push(args); },
    async reprogramar(...args) { llamadas.reprogramado.push(args); },
    async marcarFallido(...args) { llamadas.fallido.push(args); }
  };
  const broker = { publicar, async cerrar() {} };
  publicador = new PublicarEventosOutbox({
    repositorio, broker, config, publicadorId: 'worker-a',
    reloj: () => new Date('2026-12-03T19:00:00.000Z'),
    logger: loggerSilencioso, esperar: async () => {}
  });
  return { publicador, llamadas };
}

test('marca publicado solo después de una confirmación satisfactoria', async () => {
  let confirmado = false;
  const { publicador, llamadas } = ejecutarUnaVez({ publicar: async () => { confirmado = true; } });
  await publicador.ejecutar();
  assert.equal(confirmado, true);
  assert.equal(llamadas.publicado.length, 1);
  assert.equal(llamadas.reprogramado.length, 0);
});

test('reprograma fallos del broker con backoff exponencial', async () => {
  const error = Object.assign(new Error('no disponible'), { codigo: 'BROKER_NO_DISPONIBLE' });
  const { publicador, llamadas } = ejecutarUnaVez({ publicar: async () => { throw error; } });
  await publicador.ejecutar();
  assert.equal(llamadas.reprogramado.length, 1);
  assert.equal(llamadas.reprogramado[0][2].codigoError, 'BROKER_NO_DISPONIBLE');
  assert.equal(llamadas.reprogramado[0][2].proximaPublicacionEn.toISOString(), '2026-12-03T19:00:01.000Z');
});

test('maneja no enrutable y limita la cantidad de intentos', async () => {
  const error = Object.assign(new Error('returned'), { codigo: 'MENSAJE_NO_ENRUTABLE' });
  const { publicador, llamadas } = ejecutarUnaVez({
    registro: registroReclamado({ intentos: 3 }),
    publicar: async () => { throw error; }
  });
  await publicador.ejecutar();
  assert.equal(llamadas.fallido.length, 1);
  assert.equal(llamadas.fallido[0][2], 'MENSAJE_NO_ENRUTABLE');
});

test('un payload inconsistente nunca llega al broker', async () => {
  let publicaciones = 0;
  const registro = registroReclamado();
  registro.payload.schemaVersion = 2;
  const { publicador, llamadas } = ejecutarUnaVez({ registro, publicar: async () => { publicaciones += 1; } });
  await publicador.ejecutar();
  assert.equal(publicaciones, 0);
  assert.equal(llamadas.fallido[0][2], 'EVENTO_OUTBOX_INVALIDO');
});

test('el backoff es acotado y admite jitter determinista', () => {
  assert.equal(calcularBackoff(1, { baseMs: 1000, maxMs: 5000, random: () => 0.5 }), 1000);
  assert.equal(calcularBackoff(20, { baseMs: 1000, maxMs: 5000, random: () => 0.5 }), 5000);
});

test('el apagado ordenado cierra el broker y termina el ciclo', async () => {
  let cerrado = false;
  const repositorio = { reclamarLote: async () => [] };
  const broker = { publicar: async () => {}, cerrar: async () => { cerrado = true; } };
  const publicador = new PublicarEventosOutbox({
    repositorio, broker, config: { ...configPublicador, intervaloMs: 10 },
    publicadorId: 'worker-a', logger: loggerSilencioso
  });
  const ejecucion = publicador.ejecutar();
  await new Promise((resolve) => setTimeout(resolve, 2));
  await publicador.detener();
  await ejecucion;
  assert.equal(cerrado, true);
});
