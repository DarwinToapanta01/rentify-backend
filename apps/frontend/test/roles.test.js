import assert from 'node:assert/strict';
import test from 'node:test';
import { experiencia, seccionesPorPerfil } from '../lib/roles.js';

test('arrendador ve administración de propiedades', () => {
  const perfil = { capacidades: ['ARRENDADOR'] };
  assert.equal(experiencia(perfil), 'ARRENDADOR');
  assert.ok(seccionesPorPerfil(perfil).includes('propiedades'));
});

test('arrendatario no recibe navegación de propiedades', () => {
  const perfil = { capacidades: ['ARRENDATARIO'] };
  assert.equal(experiencia(perfil), 'ARRENDATARIO');
  assert.ok(!seccionesPorPerfil(perfil).includes('propiedades'));
});
