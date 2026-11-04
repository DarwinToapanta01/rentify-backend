import test from 'node:test';
import assert from 'node:assert/strict';
import { ContratoArrendamiento } from '../../src/dominio/entidades/ContratoArrendamiento.js';
import { GarantiaArrendamiento } from '../../src/dominio/entidades/GarantiaArrendamiento.js';
import { PagoArrendamiento } from '../../src/dominio/entidades/PagoArrendamiento.js';
import { Dinero } from '../../src/dominio/objetos-valor/Dinero.js';
import { PeriodoArrendamiento } from '../../src/dominio/objetos-valor/PeriodoArrendamiento.js';

const usd = (valor) => Dinero.desdeDolares(valor);
const base = {
  unidadId: 'u1', arrendadorId: 'a1', inquilinoId: 'i1', inicio: '2026-01-01', fin: '2027-01-01',
  canonMensual: usd('200.00'), montoGarantia: usd('200.00'), diaVencimiento: 10, invitacionAceptada: true
};

test('Contrato permite períodos consecutivos y rechaza superposición', () => {
  const ocupado = new PeriodoArrendamiento('2025-01-01', '2026-01-01');
  assert.equal(ContratoArrendamiento.crear(base, [ocupado]).estado, 'PENDIENTE_ACEPTACION');
  assert.throws(() => ContratoArrendamiento.crear(base, [new PeriodoArrendamiento('2026-06-01', '2027-06-01')]), { codigo: 'UNIDAD_NO_DISPONIBLE' });
});

test('Contrato no activa sin condiciones y garantía confirmada', () => {
  const contrato = ContratoArrendamiento.crear(base);
  assert.throws(() => contrato.activar({ garantiaConfirmada: false }), { codigo: 'TRANSICION_CONTRATO_INVALIDA' });
  contrato.aceptarCondiciones('i1', new Date('2025-12-01T00:00:00Z'));
  assert.throws(() => contrato.activar({ garantiaConfirmada: false }), { codigo: 'GARANTIA_NO_CONFIRMADA' });
  contrato.activar({ garantiaConfirmada: true });
  assert.equal(contrato.estado, 'ACTIVO');
});

test('Garantía insuficiente y pago insuficiente son rechazados', () => {
  const garantia = new GarantiaArrendamiento({ contratoId: 'c1', importeRecibido: usd('100.00'), medio: 'EFECTIVO' });
  assert.throws(() => garantia.confirmar(usd('200.00')), { codigo: 'GARANTIA_INSUFICIENTE' });
  const pago = new PagoArrendamiento({ cuotaId: 'q1', inquilinoId: 'i1', importe: usd('199.99'), medio: 'EFECTIVO', presentadoEn: new Date() });
  assert.throws(() => pago.aprobar(usd('200.00')), { codigo: 'IMPORTE_INSUFICIENTE' });
});
