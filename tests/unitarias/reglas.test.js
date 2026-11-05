import test from 'node:test';
import assert from 'node:assert/strict';
import { Dinero } from '../../src/dominio/objetos-valor/Dinero.js';
import { PeriodoArrendamiento } from '../../src/dominio/objetos-valor/PeriodoArrendamiento.js';
import { Cuota } from '../../src/dominio/entidades/Cuota.js';
import { CalculadorMora } from '../../src/dominio/servicios/CalculadorMora.js';
import { CalculadorDescuentoPuntualidad } from '../../src/dominio/servicios/CalculadorDescuentoPuntualidad.js';
import { ValidadorDisponibilidad } from '../../src/dominio/servicios/ValidadorDisponibilidad.js';
import { CalculadorLiquidacionGarantia } from '../../src/dominio/servicios/CalculadorLiquidacionGarantia.js';
import { GestionarCuotasPagos } from '../../src/aplicacion/casos-uso/GestionarCuotasPagos.js';
import { GestionarLiquidacionGarantia } from '../../src/aplicacion/casos-uso/GestionarLiquidacionGarantia.js';

const usd = (n) => Dinero.desdeDolares(n);

test('RN-01: tres pagos anticipados y aprobados habilitan descuento en cuarta cuota', () => {
  let racha = 0;
  for (const dias of [2, 4, 2]) {
    const r = CalculadorDescuentoPuntualidad.evaluarMes({ rachaAnterior: racha, pagoAprobado: true, diasAnticipacion: dias });
    racha = r.nuevaRacha;
  }
  assert.equal(racha, 3);
  const cuarta = CalculadorDescuentoPuntualidad.calcularCuota({ canon: usd('200.00'), descuentoHabilitado: true });
  assert.equal(cuarta.total.centavos, 19000);
  assert.equal(cuarta.rachaReiniciada, true);
});

test('RN-01: pago no aprobado o insuficientemente anticipado rompe la racha', () => {
  const r = CalculadorDescuentoPuntualidad.evaluarMes({ rachaAnterior: 2, pagoAprobado: false, diasAnticipacion: 5 });
  assert.equal(r.nuevaRacha, 0);
  const r2 = CalculadorDescuentoPuntualidad.evaluarMes({ rachaAnterior: 2, pagoAprobado: true, diasAnticipacion: 1 });
  assert.equal(r2.nuevaRacha, 0);
});

test('RN-01: el período beneficiado no cuenta para la siguiente racha de ocho períodos', async () => {
  const cuotas = [];
  const repositorio = {
    buscarContratoArrendador: async () => ({
      id: 'contrato-1',
      estado: 'ACTIVO',
      inicio: new Date('2026-01-01T00:00:00.000Z'),
      fin: new Date('2027-01-01T00:00:00.000Z'),
      canonMensual: '200.00',
      diaVencimiento: 10
    }),
    listarCuotas: async () => cuotas,
    crearCuota: async (cuota) => {
      const fila = {
        ...cuota,
        canonBase: '200.00',
        descuento: (cuota.descuento.centavos / 100).toFixed(2),
        moraConfirmada: '0.00',
        pagos: []
      };
      cuotas.push(fila);
      return fila;
    }
  };
  const caso = new GestionarCuotasPagos({ repositorio });
  const pagarAnticipadamente = (cuota) => {
    cuota.estado = 'PAGADA';
    cuota.pagos.push({
      estado: 'APROBADO',
      presentadoEn: new Date(`${cuota.periodo}-08T00:00:00.000Z`)
    });
  };

  for (let indice = 0; indice < 3; indice += 1) {
    const cuota = await caso.generarSiguiente('contrato-1', 'arrendador-1');
    pagarAnticipadamente(cuota);
  }

  const cuarta = await caso.generarSiguiente('contrato-1', 'arrendador-1');
  assert.equal(cuarta.descuento, '10.00');
  pagarAnticipadamente(cuarta);

  const quinta = await caso.generarSiguiente('contrato-1', 'arrendador-1');
  assert.equal(quinta.descuento, '0.00');
  pagarAnticipadamente(quinta);

  for (let indice = 0; indice < 2; indice += 1) {
    const cuota = await caso.generarSiguiente('contrato-1', 'arrendador-1');
    assert.equal(cuota.descuento, '0.00');
    pagarAnticipadamente(cuota);
  }

  const octava = await caso.generarSiguiente('contrato-1', 'arrendador-1');
  assert.equal(octava.periodo, '2026-08');
  assert.equal(octava.descuento, '10.00');
});

test('RN-02: recargo simple de 1 % durante cinco días', () => {
  assert.equal(CalculadorMora.calcular(usd('200.00'), 5).centavos, 1000);
  assert.equal(CalculadorMora.calcular(usd('200.00'), 0).centavos, 0);
});

test('RN-03: una cuota pagada queda inmutable', () => {
  const cuota = new Cuota({ id: 'C1', canon: usd('200.00') });
  cuota.registrarPagoPendiente();
  cuota.aprobarPago();
  assert.throws(() => cuota.cambiarCanon(usd('300.00')), /no puede modificarse/);
  assert.throws(() => cuota.registrarPagoPendiente(), /no puede modificarse/);
});

test('RN-04: solapamiento de períodos queda prohibido', () => {
  const existente = new PeriodoArrendamiento('2026-01-01', '2027-01-01');
  assert.throws(() => ValidadorDisponibilidad.validar(new PeriodoArrendamiento('2026-06-01', '2026-08-01'), [existente]), /ocupada/);
  assert.equal(ValidadorDisponibilidad.validar(new PeriodoArrendamiento('2027-01-01', '2028-01-01'), [existente]), true);
});

test('RN-05: liquidación resta solo cargos aprobados y evita saldo negativo', () => {
  const r = CalculadorLiquidacionGarantia.calcular(usd('200.00'), [
    { importe: usd('35.00'), aprobado: true },
    { importe: usd('20.00'), aprobado: true },
    { importe: usd('90.00'), aprobado: false }
  ]);
  assert.equal(r.devolucion.centavos, 14500);
  assert.equal(r.totalCargos.centavos, 5500);
});

test('RN-05: cargos mayores que la garantía generan saldo pendiente', () => {
  const r = CalculadorLiquidacionGarantia.calcular(usd('100.00'), [{ importe: usd('150.00'), aprobado: true }]);
  assert.equal(r.devolucion.centavos, 0);
  assert.equal(r.saldoPendiente.centavos, 5000);
});

test('RN-05: el caso de uso calcula dentro de una única unidad transaccional', async () => {
  let operacionesAtomicas = 0;
  const repositorio = {
    liquidarGarantiaAtomica: async ({ contratoId, arrendadorId, calcular }) => {
      operacionesAtomicas += 1;
      assert.equal(contratoId, 'contrato-1');
      assert.equal(arrendadorId, 'arrendador-1');
      const resultado = calcular({
        garantiaRecibida: '200.00',
        cargos: [{ id: 'cargo-1', importe: '50.00', estado: 'APROBADO' }]
      });
      return {
        montoCargos: resultado.totalCargos.aJSON().importe,
        montoDevolucion: resultado.devolucion.aJSON().importe,
        saldoPendiente: resultado.saldoPendiente.aJSON().importe
      };
    }
  };

  const resultado = await new GestionarLiquidacionGarantia({ repositorio }).liquidar('contrato-1', 'arrendador-1');
  assert.equal(operacionesAtomicas, 1);
  assert.deepEqual(resultado, {
    montoCargos: '50.00',
    montoDevolucion: '150.00',
    saldoPendiente: '0.00'
  });
});
