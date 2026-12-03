import assert from 'node:assert/strict';
import test from 'node:test';
import { crearAplicacion, manejadorErrores } from '../src/presentacion/http/crearAplicacion.js';

test('inicia Express y responde el endpoint de salud', async (t) => {
  const servidor = crearAplicacion({ serviceName: 'rentify-notificaciones', version: '0.1.0' }).listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  const { port } = servidor.address();
  const respuesta = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(respuesta.status, 200);
  assert.deepEqual(await respuesta.json(), {
    status: 'ok',
    service: 'rentify-notificaciones',
    version: '0.1.0'
  });
});

test('centraliza errores HTTP sin filtrar detalles', () => {
  let estado;
  let cuerpo;
  const res = {
    status(valor) { estado = valor; return this; },
    json(valor) { cuerpo = valor; }
  };
  const errorOriginal = console.error;
  console.error = () => {};
  try {
    manejadorErrores(new Error('secreto interno'), {}, res, () => {});
  } finally {
    console.error = errorOriginal;
  }
  assert.equal(estado, 500);
  assert.deepEqual(cuerpo, { status: 'error', code: 'INTERNAL_ERROR' });
});

test('reporta indisponibilidad cuando RabbitMQ no está conectado', async (t) => {
  const servidor = crearAplicacion({
    serviceName: 'rentify-notificaciones',
    version: '0.1.0',
    estaListo: () => false
  }).listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  const respuesta = await fetch(`http://127.0.0.1:${servidor.address().port}/health`);
  assert.equal(respuesta.status, 503);
  assert.equal((await respuesta.json()).status, 'unavailable');
});
