import assert from 'node:assert/strict';
import test from 'node:test';
import { crearToast } from '../lib/toast.js';

test('crea toasts reutilizables de éxito y error', () => {
  assert.deepEqual(crearToast('Guardado'), {mensaje:'Guardado',tipo:'success'});
  assert.deepEqual(crearToast('No autorizado','error'), {mensaje:'No autorizado',tipo:'error'});
  assert.throws(()=>crearToast('Mensaje','warning'), /TIPO_TOAST_INVALIDO/);
});
