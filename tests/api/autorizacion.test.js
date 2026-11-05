import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { crearRutasPropiedades } from '../../src/presentacion/rutas/rutasPropiedades.js';
import { crearAutenticar } from '../../src/presentacion/middlewares/autenticar.js';

const idArrendatario = '00000000-0000-4000-8000-000000000002';

test('POST /api/v1/propiedades rechaza con 403 a un ARRENDATARIO antes de ejecutar el controlador', async () => {
  const app = express();
  app.use(express.json());
  let controladorEjecutado = false;
  const controlador = new Proxy({}, { get: () => ((_req, res) => {
    controladorEjecutado = true;
    return res.status(201).json({ exito: true });
  }) });
  app.use('/api/v1', crearRutasPropiedades({
    middlewareAutenticacion: crearAutenticar({
      repositorioUsuarios: { buscarPorId: async () => ({ id: idArrendatario, rol: 'ARRENDATARIO' }) },
      obtenerModo: () => 'desarrollo',
      obtenerEntorno: () => 'test'
    }),
    controlador
  }));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/propiedades`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-usuario-demo': idArrendatario },
      body: JSON.stringify({ nombre: 'Intento', tipo: 'CASA', direccion: 'Dirección' })
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).codigo, 'ACCESO_DENEGADO');
    assert.equal(controladorEjecutado, false);
  } finally {
    await new Promise((resolver) => server.close(resolver));
  }
});

test('El middleware de desarrollo no autentica por HTTP cuando el entorno es producción', async () => {
  let consultoBase = false;
  const app = express();
  app.get('/protegida', crearAutenticar({
    repositorioUsuarios: { buscarPorId: async () => { consultoBase = true; return { id: idArrendatario, rol: 'ARRENDATARIO' }; } },
    obtenerModo: () => 'desarrollo',
    obtenerEntorno: () => 'production'
  }), (_req, res) => res.json({ exito: true }));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/protegida`, {
      headers: { 'x-usuario-demo': idArrendatario }
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).codigo, 'CONFIGURACION_AUTENTICACION_INSEGURA');
    assert.equal(consultoBase, false);
  } finally {
    await new Promise((resolver) => server.close(resolver));
  }
});
