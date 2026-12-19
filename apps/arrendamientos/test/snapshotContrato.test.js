import test from 'node:test';
import assert from 'node:assert/strict';
import { validarSnapshotContrato } from '../src/dominio/snapshotContrato.js';

test('exige datos de ambas partes, inmueble, unidad y condiciones', () => {
  assert.throws(() => validarSnapshotContrato({}), error =>
    error.codigo === 'DATOS_CONTRACTUALES_INCOMPLETOS' && error.faltantes.includes('arrendatario.numeroIdentificacion'));
});

test('acepta una garantía cero sin reemplazar valores reales', () => {
  const persona = { nombre:'Persona', apellido:'Prueba', tipoDocumento:'PASAPORTE', numeroIdentificacion:'TEST123' };
  const snapshot = { arrendador:persona, arrendatario:persona,
    propiedad:{direccion:'Dirección de prueba', descripcion:'Descripción de prueba'}, unidad:{codigo:'A1', tipo:'DEPARTAMENTO'},
    contrato:{id:'test', inicio:'2027-01-01', fin:'2028-01-01', canonMensual:'100.00', montoGarantia:'0.00', diaVencimiento:1} };
  assert.equal(validarSnapshotContrato(snapshot), snapshot);
});
