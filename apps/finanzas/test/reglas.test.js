import assert from 'node:assert/strict';
import test from 'node:test';
import { descuentoPuntual, liquidar, moraSimple } from '../src/dominio/reglas.js';

test('RN-01 aplica 5% solo tras tres pagos aprobados y anticipados', () => {
  assert.equal(descuentoPuntual(20000, [{ descuento: 0, aprobado: true, diasAnticipacion: 2 }, { descuento: 0, aprobado: true, diasAnticipacion: 4 }, { descuento: 0, aprobado: true, diasAnticipacion: 2 }]), 1000);
  assert.equal(descuentoPuntual(20000, [{ descuento: 0, aprobado: true, diasAnticipacion: 2 }, { descuento: 0, aprobado: false, diasAnticipacion: 4 }, { descuento: 0, aprobado: true, diasAnticipacion: 2 }]), 0);
});
test('RN-01 una cuota impaga intermedia rompe la racha', () => {
  const historial = [{ descuento: 0, aprobado: true, diasAnticipacion: 2 }, { descuento: 0, aprobado: true, diasAnticipacion: 3 }, { descuento: 0, aprobado: true, diasAnticipacion: 2 }, { descuento: 0, aprobado: false, diasAnticipacion: 0 }];
  assert.equal(descuentoPuntual(20000, historial), 0);
});
test('RN-02 calcula mora simple sin capitalización', () => assert.equal(moraSimple(20000, 5, 1), 1000));
test('RN-05 separa devolución y saldo sin negativos', () => {
  assert.deepEqual(liquidar(30000, [10000, 5000]), { total: 15000, devolucion: 15000, saldo: 0 });
  assert.deepEqual(liquidar(10000, [15000]), { total: 15000, devolucion: 0, saldo: 5000 });
});
