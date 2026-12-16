import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { crearCabecerasContexto, crearMiddlewareContextoInterno } from '../src/index.js';
import vector from './fixtures/context-v1.json' with { type: 'json' };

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

test('firma el sujeto externo opcional de forma retrocompatible', () => {
  const timestamp = 1_000_000;
  const path = '/api/v1/usuarios/me';
  const headers = crearCabecerasContexto({ secret, method: 'GET', path, userId, capabilities: ['ARRENDATARIO'], timestamp, externalSubject: 'auth0|synthetic-user' });
  const req = { method: 'GET', originalUrl: path, get: (nombre) => headers[nombre] };
  crearMiddlewareContextoInterno({ secret, reloj: () => timestamp })(req, {}, () => {});
  assert.equal(req.usuario.identidadExterna, 'auth0|synthetic-user');
});

test('firma correo verificado opcional y rechaza su manipulación', () => {
  const path = '/api/v1/usuarios/me', timestamp = Date.now(), nonce = randomUUID();
  const headers = crearCabecerasContexto({ secret, method: 'GET', path, userId, capabilities: ['ARRENDATARIO'], timestamp,
    externalSubject: 'auth0|correo', nonce, verifiedEmail: 'Tenant@Example.test' });
  let usuario; const req = { method: 'GET', originalUrl: path, get: nombre => headers[nombre] };
  crearMiddlewareContextoInterno({ secret, reloj: () => timestamp })(req, { status: () => ({ json: () => assert.fail() }) }, () => { usuario = req.usuario; });
  assert.equal(usuario.correoVerificado, 'tenant@example.test');
  headers['x-rentify-verified-email'] = 'attacker@example.test';
  let status; crearMiddlewareContextoInterno({ secret, reloj: () => timestamp })({ method: 'GET', originalUrl: path, get: nombre => headers[nombre] }, { status: code => { status = code; return { json() {} }; } }, () => assert.fail());
  assert.equal(status, 401);
});

test('produce el vector de interoperabilidad Node.js/Python', () => {
  const headers = crearCabecerasContexto({ secret: vector.secret, method: vector.method, path: vector.path, userId: vector.userId,
    capabilities: vector.capabilities, timestamp: vector.timestamp, externalSubject: vector.subject, nonce: vector.nonce });
  assert.equal(headers['x-rentify-context-signature'], vector.signature);
});
