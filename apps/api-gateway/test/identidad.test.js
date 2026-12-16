import assert from 'node:assert/strict';
import test from 'node:test';
import { capacidadesDesdeClaims, correoVerificadoDesdeClaims } from '../src/identidad.js';

const namespace = 'https://rentify.app';

test('acepta únicamente roles Rentify asignados en el claim namespaced', () => {
  assert.deepEqual(capacidadesDesdeClaims({
    [`${namespace}/roles`]: ['ARRENDATARIO', 'ARRENDADOR', 'OTRO']
  }, namespace), ['ARRENDADOR', 'ARRENDATARIO']);
});

test('rechaza una identidad sin claims de autorización', () => {
  assert.deepEqual(capacidadesDesdeClaims({ sub: 'auth0|sin-roles' }, namespace), []);
});

test('rechaza roles y permisos incorrectos sin inventar capacidades', () => {
  assert.deepEqual(capacidadesDesdeClaims({
    [`${namespace}/roles`]: ['ADMIN', 'PROPIETARIO'],
    permissions: ['read:properties', 'write:all']
  }, namespace), []);
});

test('mantiene compatibilidad con capabilities namespaced y permissions exactos', () => {
  assert.deepEqual(capacidadesDesdeClaims({
    [`${namespace}/capabilities`]: ['arrendatario'],
    permissions: ['ARRENDADOR']
  }, namespace), ['ARRENDADOR', 'ARRENDATARIO']);
});

test('solo propaga correo namespaced confirmado por Auth0', () => {
  assert.equal(correoVerificadoDesdeClaims({ [`${namespace}/email`]: ' Tenant@Example.test ', [`${namespace}/email_verified`]: true }, namespace), 'tenant@example.test');
  assert.equal(correoVerificadoDesdeClaims({ [`${namespace}/email`]: 'tenant@example.test', [`${namespace}/email_verified`]: false }, namespace), undefined);
});
