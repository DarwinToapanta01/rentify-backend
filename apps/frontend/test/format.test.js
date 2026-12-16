import assert from 'node:assert/strict';
import test from 'node:test';
import { fechaCorta, moneda } from '../lib/format.js';
test('formatea importes y fechas para presentación sin alterar valores',()=>{
  assert.match(moneda('1250.5'),/1[.,]250/);
  assert.match(fechaCorta('2026-12-15T00:00:00.000Z'),/2026/);
});
