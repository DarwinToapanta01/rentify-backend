import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { crearApp } from '../src/presentacion/app.js';
const secret = 'rentify-test-internal-secret-32-bytes-minimum', id = '00000000-0000-4000-8000-000000000001';
test('protege Finanzas y expone healthcheck', async (t) => {
  const server = crearApp({ gestion: { listarCuotas: async () => [] }, secret }).listen(0); await once(server, 'listening'); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`, path = `/api/v1/contratos/${id}/cuotas`;
  assert.equal((await fetch(base + '/health')).status, 200); assert.equal((await fetch(base + path)).status, 401);
  const headers = crearCabecerasContexto({ secret, method: 'GET', path, userId: id, capabilities: ['ARRENDADOR'] });
  assert.equal((await fetch(base + path, { headers })).status, 200);
});
