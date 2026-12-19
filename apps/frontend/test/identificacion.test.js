import test from 'node:test';
import assert from 'node:assert/strict';
import { cedulaValida, esEcuador } from '../lib/identificacion.js';

test('cédulas sintéticas: territorio, tercer dígito y módulo 10', () => {
  for (const valor of ['0100000009', '3000000004']) assert.equal(cedulaValida(valor), true);
  for (const valor of ['010000000', '0100000008', '0000000000', '0160000000', '010000000X']) assert.equal(cedulaValida(valor), false);
  assert.equal(esEcuador('República del Ecuador'), true);
});
