import test from 'node:test';
import assert from 'node:assert/strict';
import { mensajeOnboarding, opcionesOnboarding } from '../lib/onboarding.js';

test('onboarding ofrece únicamente los dos roles de negocio',()=>{
  assert.deepEqual(Object.keys(opcionesOnboarding).sort(),['ARRENDADOR','ARRENDATARIO']);
});
test('errores de autenticación, conflicto y disponibilidad son diferenciados',()=>{
  assert.match(mensajeOnboarding({status:401}),/sesión/i);
  assert.match(mensajeOnboarding({status:403}),/autorización/i);
  assert.match(mensajeOnboarding({status:409}),/incompatible/i);
  assert.match(mensajeOnboarding({status:429}),/demasiados/i);
  assert.match(mensajeOnboarding({status:503}),/misma opción/i);
  assert.match(mensajeOnboarding(new TypeError('network')),/conexión/i);
});
