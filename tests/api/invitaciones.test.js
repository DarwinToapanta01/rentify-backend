import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { crearRutasInvitaciones } from '../../src/presentacion/rutas/rutasInvitaciones.js';

const ID = '00000000-0000-4000-8000-000000000001';
const UNIDAD = '10000000-0000-4000-8000-000000000001';
const TOKEN = 'a'.repeat(43);

function crearServidor() {
  const controlador = {
    crear: (_req, res) => res.status(201).json({ exito: true }),
    listarArrendador: (_req, res) => res.json({ exito: true, datos: [] }),
    listarArrendatario: (_req, res) => res.json({ exito: true, datos: [] }),
    aceptar: (_req, res) => res.json({ exito: true, datos: { estado: 'ACEPTADA' } }),
    rechazar: (_req, res) => res.json({ exito: true, datos: { estado: 'RECHAZADA' } }),
    cancelar: (_req, res) => res.json({ exito: true, datos: { estado: 'CANCELADA' } }),
    reenviar: (_req, res) => res.json({ exito: true, datos: { estadoEnvio: 'ENVIADO' } })
  };
  const autenticacion = (req, _res, next) => {
    req.usuario = { id: ID, rol: req.get('x-rol-prueba') };
    next();
  };
  const app = express();
  app.use(express.json());
  app.use('/api/v1', crearRutasInvitaciones({ middlewareAutenticacion: autenticacion, controlador }));
  return app.listen(0);
}

async function solicitar(server, ruta, rol, body) {
  return fetch(`http://127.0.0.1:${server.address().port}${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-rol-prueba': rol },
    body: JSON.stringify(body)
  });
}

test('Rutas de invitaciones permiten crear al arrendador y rechazan al arrendatario', async () => {
  const server = crearServidor();
  const body = { unidadId: UNIDAD, nombreDestinatario: 'Luis', apellidoDestinatario: 'Ejemplo', correo: 'luis@example.com' };
  try {
    assert.equal((await solicitar(server, '/api/v1/invitaciones', 'ARRENDADOR', body)).status, 201);
    assert.equal((await solicitar(server, '/api/v1/invitaciones', 'ARRENDATARIO', body)).status, 403);
  } finally {
    await new Promise((resolver) => server.close(resolver));
  }
});

test('Solo arrendatario puede aceptar o rechazar una invitación', async () => {
  const server = crearServidor();
  try {
    assert.equal((await solicitar(server, '/api/v1/invitaciones/aceptar', 'ARRENDATARIO', { token: TOKEN })).status, 200);
    assert.equal((await solicitar(server, '/api/v1/invitaciones/aceptar', 'ARRENDADOR', { token: TOKEN })).status, 403);
    assert.equal((await solicitar(server, '/api/v1/invitaciones/rechazar', 'ARRENDATARIO', { token: TOKEN })).status, 200);
  } finally {
    await new Promise((resolver) => server.close(resolver));
  }
});
