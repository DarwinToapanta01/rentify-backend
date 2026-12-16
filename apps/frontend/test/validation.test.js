import assert from 'node:assert/strict';
import test from 'node:test';
import { esDinero, esUuid, periodoContratoValido } from '../lib/validation.js';

test('valida UUID e importes con las mismas restricciones de las APIs', () => {
  assert.equal(esUuid('00000000-0000-4000-8000-000000000001'), true);
  assert.equal(esUuid('no-es-uuid'), false);
  assert.equal(esDinero('200.00'), true); assert.equal(esDinero('-1'), false); assert.equal(esDinero('1.999'), false);
});
test('valida períodos semiabiertos ordenados', () => {
  assert.equal(periodoContratoValido({ inicio: '2027-01-01', fin: '2028-01-01' }), true);
  assert.equal(periodoContratoValido({ inicio: '2028-01-01', fin: '2027-01-01' }), false);
});
