import assert from 'node:assert/strict';
import test from 'node:test';
import { RepositorioPublicacionOutboxPrisma } from '../../src/infraestructura/outbox/RepositorioPublicacionOutboxPrisma.js';

test('la reclamación usa SKIP LOCKED y recupera reclamos vencidos', async () => {
  let consulta;
  let valores;
  const tx = {
    async $queryRaw(strings, ...interpolaciones) {
      consulta = strings.join('?');
      valores = interpolaciones;
      return [{ id: 'evento' }];
    }
  };
  const prisma = { $transaction: (callback) => callback(tx) };
  const filas = await new RepositorioPublicacionOutboxPrisma(prisma).reclamarLote({
    publicadorId: 'worker-a', tamano: 5, vencimientoReclamoSegundos: 60
  });
  assert.equal(filas.length, 1);
  assert.match(consulta, /FOR UPDATE SKIP LOCKED/);
  assert.match(consulta, /make_interval/);
  assert.match(consulta, /"reclamadoPor"/);
  assert.deepEqual(valores, [60, 5, 'worker-a']);
});

test('las actualizaciones exigen que el evento siga perteneciendo al publicador', async () => {
  let argumento;
  const prisma = { eventoOutbox: { updateMany: async (valor) => { argumento = valor; return { count: 1 }; } } };
  const repositorio = new RepositorioPublicacionOutboxPrisma(prisma);
  await repositorio.marcarPublicado('id', 'worker-a', new Date());
  assert.deepEqual(argumento.where, { id: 'id', estado: 'RECLAMADO', reclamadoPor: 'worker-a' });
});
