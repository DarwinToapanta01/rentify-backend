import assert from 'node:assert/strict';
import test from 'node:test';
import { GestionarPropiedades } from '../src/aplicacion/casos-uso/GestionarPropiedades.js';
import { Propiedad } from '../src/dominio/entidades/Propiedad.js';
import { UnidadArrendable } from '../src/dominio/entidades/UnidadArrendable.js';

const propietario = '00000000-0000-4000-8000-000000000001';
const datos = { nombre: 'Edificio Sol', tipo: 'EDIFICIO', direccion: 'Calle 1' };
const unidad = { codigo: 'h-101', tipo: 'HABITACION', canonBase: '180.00' };

test('conserva validaciones de Propiedad y Unidad del monolito', () => {
  assert.equal(new Propiedad({ ...datos, propietarioId: propietario }).nombre, 'Edificio Sol');
  assert.throws(() => new Propiedad({ ...datos, tipo: 'FALSO', propietarioId: propietario }), { codigo: 'TIPO_PROPIEDAD_INVALIDO' });
  assert.equal(new UnidadArrendable({ ...unidad, propiedadId: 'p1' }).codigo, 'H-101');
  assert.throws(() => new UnidadArrendable({ ...unidad, canonBase: '0', propiedadId: 'p1' }), { codigo: 'CANON_INVALIDO' });
});

test('protege recursos por propietario y rechaza códigos duplicados normalizados', async () => {
  const repositorio = { buscarPropia: async (_id, id) => id === propietario ? { id: 'p1', propietarioId: propietario } : null };
  const casoUso = new GestionarPropiedades(repositorio);
  await assert.rejects(casoUso.obtener('p1', '00000000-0000-4000-8000-000000000099'), { codigo: 'PROPIEDAD_NO_ENCONTRADA' });
  await assert.rejects(casoUso.agregarUnidades('p1', propietario, [unidad, { ...unidad, codigo: 'H-101' }]), { codigo: 'CODIGO_DUPLICADO' });
});
