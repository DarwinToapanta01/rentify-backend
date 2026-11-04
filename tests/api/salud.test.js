import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAplicacion } from '../../src/app.js';

test('GET /api/v1/salud responde correctamente', async () => {
  const server = crearAplicacion().listen(0);
  try {
    const puerto = server.address().port;
    const response = await fetch(`http://127.0.0.1:${puerto}/api/v1/salud`);
    assert.equal(response.status, 200);
    const json = await response.json();
    assert.equal(json.aplicacion, 'Rentify');
  } finally {
    await new Promise((resolver) => server.close(resolver));
  }
});

test('GET /api/v1/usuarios/me sin token responde 401', async () => {
  const modoAnterior = process.env.AUTH_MODO;
  process.env.AUTH_MODO = 'auth0';
  const server = crearAplicacion().listen(0);
  try {
    const puerto = server.address().port;
    const response = await fetch(`http://127.0.0.1:${puerto}/api/v1/usuarios/me`);
    assert.equal(response.status, 401);
    assert.equal((await response.json()).codigo, 'NO_AUTENTICADO');
  } finally {
    if (modoAnterior === undefined) delete process.env.AUTH_MODO;
    else process.env.AUTH_MODO = modoAnterior;
    await new Promise((resolver) => server.close(resolver));
  }
});
