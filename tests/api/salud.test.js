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
