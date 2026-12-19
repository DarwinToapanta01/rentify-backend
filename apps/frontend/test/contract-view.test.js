import assert from 'node:assert/strict';
import test from 'node:test';
import { agruparCuotasPorMes, construirSeguimiento, estadoCalendario } from '../lib/contract-view.js';

test('seguimiento contractual refleja únicamente evidencia persistida', () => {
  const pasos = construirSeguimiento({
    contrato: { estado:'PENDIENTE_GARANTIA', creadoEn:'2026-01-02', aceptadoEn:'2026-01-03', versionTerminos:'v1' },
    invitacion: { estado:'ACEPTADA', creadaEn:'2026-01-01', respondidaEn:'2026-01-02' },
    garantia: { registradoEn:'2026-01-04', confirmadoEn:null }
  });
  assert.equal(pasos.find(p => p.id === 'condiciones').estado, 'completado');
  assert.equal(pasos.find(p => p.id === 'garantia').estado, 'actual');
  assert.equal(pasos.find(p => p.id === 'activacion').estado, 'pendiente');
});

test('estado del calendario usa la mora autoritativa recibida del backend', () => {
  assert.equal(estadoCalendario({ estado:'PENDIENTE' }, { diasAtraso:3 }), 'VENCIDA');
  assert.equal(estadoCalendario({ estado:'PENDIENTE' }, { diasAtraso:0 }), 'PENDIENTE');
  assert.equal(estadoCalendario({ estado:'PAGADA' }, { diasAtraso:9 }), 'PAGADA');
});

test('cuotas se agrupan por el mes real de vencimiento', () => {
  const grupos = agruparCuotasPorMes([{ id:'2', venceEn:'2026-02-10' }, { id:'1', venceEn:'2026-01-10' }]);
  assert.deepEqual(grupos.map(([mes]) => mes), ['2026-01', '2026-02']);
});
