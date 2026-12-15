import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { GestionarPropiedades } from '../src/aplicacion/casos-uso/GestionarPropiedades.js';
import { PrismaClient } from '../src/infraestructura/persistencia/cliente-generado/index.js';
import { RepositorioPropiedadesPrisma } from '../src/infraestructura/persistencia/RepositorioPropiedadesPrisma.js';

const databaseUrl = process.env.TEST_PROPERTIES_DATABASE_URL;
const nombreBase = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
if (databaseUrl && !/(properties|propiedades).*(test)|test.*(properties|propiedades)/i.test(nombreBase)) {
  throw new Error('TEST_PROPERTIES_DATABASE_URL debe ser una base aislada de pruebas');
}
const pruebaPostgres = databaseUrl ? test : test.skip;

pruebaPostgres('persiste inventario autónomo y aísla recursos por propietario', async () => {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  const casoUso = new GestionarPropiedades(new RepositorioPropiedadesPrisma(prisma));
  const propietario = randomUUID(); const intruso = randomUUID(); let propiedad;
  try {
    propiedad = await casoUso.crear({ nombre: 'Edificio Integración', tipo: 'EDIFICIO', direccion: 'Calle Test' }, propietario);
    const unidades = await casoUso.agregarUnidades(propiedad.id, propietario, [
      { codigo: 'a-1', tipo: 'DEPARTAMENTO', canonBase: '450.00' },
      { codigo: 'a-2', tipo: 'DEPARTAMENTO', canonBase: '500.00' }
    ]);
    assert.deepEqual(unidades.map(({ codigo }) => codigo), ['A-1', 'A-2']);
    await assert.rejects(casoUso.obtener(propiedad.id, intruso), { codigo: 'PROPIEDAD_NO_ENCONTRADA' });
    await assert.rejects(casoUso.agregarUnidades(propiedad.id, propietario,
      [{ codigo: 'a-1', tipo: 'DEPARTAMENTO', canonBase: '600.00' }]), (error) => error.code === 'P2002');
  } finally {
    if (propiedad) {
      await prisma.unidadArrendable.deleteMany({ where: { propiedadId: propiedad.id } });
      await prisma.propiedad.deleteMany({ where: { id: propiedad.id } });
    }
    await prisma.$disconnect();
  }
});
