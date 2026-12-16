import assert from 'node:assert/strict';
import test from 'node:test';
import { api, ErrorApi, mensajeError } from '../lib/api-client.js';

test('cliente usa exclusivamente el BFF /api/gateway', async (t) => {
  const anterior = global.fetch; t.after(() => { global.fetch = anterior; }); let llamada;
  global.fetch = async (url, options) => { llamada = { url, options }; return Response.json({ exito: true, datos: [{ id: 'p1' }] }); };
  assert.deepEqual(await api('propiedades'), [{ id: 'p1' }]);
  assert.equal(llamada.url, '/api/gateway/propiedades');
});

test('conserva códigos 401, 403 y 503 y muestra indisponibilidad', async (t) => {
  const anterior = global.fetch; t.after(() => { global.fetch = anterior; });
  for (const status of [401, 403, 503]) {
    global.fetch = async () => Response.json({ codigo: status === 503 ? 'SERVICIO_NO_DISPONIBLE' : 'ACCESO_DENEGADO', mensaje: 'fallo' }, { status });
    await assert.rejects(() => api('contratos'), (error) => error instanceof ErrorApi && error.status === status);
  }
  assert.match(mensajeError(new ErrorApi(503, {})), /temporalmente no disponible/i);
});
