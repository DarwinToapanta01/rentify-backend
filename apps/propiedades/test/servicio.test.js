import assert from 'node:assert/strict';
import test from 'node:test';
import { crearServicio } from '../src/composicion/crearServicio.js';

test('inicia y detiene el proceso HTTP junto con su conexión de datos', async () => {
  const prisma = { conectado: false, async $connect() { this.conectado = true; }, async $disconnect() { this.conectado = false; } };
  const repositorio = { listarPorPropietario: async () => [] };
  const autenticar = (req, _res, next) => { req.usuario = { id: '00000000-0000-4000-8000-000000000001', capacidades: ['ARRENDADOR'] }; next(); };
  const servicio = crearServicio({ serviceName: 'rentify-propiedades', version: 'test', port: 0,
    identity: { secret: 'rentify-test-internal-secret-32-bytes-minimum', maxAgeMs: 60_000 } },
  { prisma, repositorio, autenticar, logger: { info() {} } });
  const direccion = await servicio.iniciar();
  assert.ok(direccion.port > 0);
  assert.equal(prisma.conectado, true);
  assert.equal((await fetch(`http://127.0.0.1:${direccion.port}/health`)).status, 200);
  await servicio.detener();
  assert.equal(prisma.conectado, false);
  assert.equal(servicio.servidor.listening, false);
});
