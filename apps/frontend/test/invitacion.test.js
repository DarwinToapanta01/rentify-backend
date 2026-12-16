import assert from 'node:assert/strict';
import test from 'node:test';
import { puedeConfirmarInvitacion, unidadesHabilitadas } from '../lib/invitacion.js';

test('selección de unidad excluye unidades inhabilitadas', () => {
  assert.deepEqual(unidadesHabilitadas([{id:'a',habilitada:true},{id:'b',habilitada:false}]).map(x=>x.id), ['a']);
});

test('invitación requiere unidad y arrendatario resuelto', () => {
  assert.equal(puedeConfirmarInvitacion({unitId:'unit',tenant:{id:'tenant'}}), true);
  assert.equal(puedeConfirmarInvitacion({unitId:'unit',tenant:null}), false);
});
