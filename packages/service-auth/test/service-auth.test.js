import assert from 'node:assert/strict';
import test from 'node:test';
import { crearCabecerasContexto, crearMiddlewareContextoInterno } from '../src/index.js';

const secret = 'rentify-test-internal-secret-32-bytes-minimum';
const userId = '00000000-0000-4000-8000-000000000001';

test('firma y verifica identidad interna ligada al método y ruta', () => {
  const timestamp = 1_000_000;
  const headers = crearCabecerasContexto({ secret, method: 'GET', path: '/api/v1/propiedades', userId,
    capabilities: ['ARRENDADOR'], timestamp });
  const req = { method: 'GET', originalUrl: '/api/v1/propiedades', get: (nombre) => headers[nombre] };
  let siguiente = false;
  crearMiddlewareContextoInterno({ secret, reloj: () => timestamp })(req, {}, () => { siguiente = true; });
  assert.equal(siguiente, true);
  assert.deepEqual(req.usuario, { id: userId, capacidades: ['ARRENDADOR'] });
});

test('rechaza firma alterada, ruta diferente y contexto vencido', () => {
  const timestamp = 1_000_000;
  const headers = crearCabecerasContexto({ secret, method: 'GET', path: '/api/v1/propiedades', userId,
    capabilities: ['ARRENDADOR'], timestamp });
  for (const { req, ahora } of [
    { req: { method: 'POST', originalUrl: '/api/v1/propiedades', get: (nombre) => headers[nombre] }, ahora: timestamp },
    { req: { method: 'GET', originalUrl: '/api/v1/propiedades', get: (nombre) => nombre === 'x-rentify-context-signature' ? '0'.repeat(64) : headers[nombre] }, ahora: timestamp },
    { req: { method: 'GET', originalUrl: '/api/v1/propiedades', get: (nombre) => headers[nombre] }, ahora: timestamp + 120_000 }
  ]) {
    let estado;
    const res = { status(valor) { estado = valor; return this; }, json() {} };
    crearMiddlewareContextoInterno({ secret, reloj: () => ahora })(req, res, () => {});
    assert.equal(estado, 401);
  }
});
