import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ErrorDominio } from '../../src/dominio/errores/ErrorDominio.js';
import { manejadorErrores } from '../../src/presentacion/middlewares/manejadorErrores.js';
import { crearRutasContratos } from '../../src/presentacion/rutas/rutasContratos.js';
import { crearRutasPropiedades } from '../../src/presentacion/rutas/rutasPropiedades.js';
import { crearRutasInvitaciones } from '../../src/presentacion/rutas/rutasInvitaciones.js';

const ID = '00000000-0000-4000-8000-000000000001';
const INVITACION = '10000000-0000-4000-8000-000000000001';

function servidor() {
  const ok = (_req, res) => res.json({ exito: true });
  const creado = (_req, res) => res.status(201).json({ exito: true });
  const controlador = {
    crear: creado, aceptarCondiciones: ok, registrarGarantia: creado, confirmarGarantia: ok,
    activar: ok, finalizar: ok, listarCuotas: ok, generarCuota: creado, registrarPago: creado,
    aprobarPago: ok, rechazarPago: ok, consultarMora: ok,
    modificarCuota: (_req, _res, next) => next(new ErrorDominio('CUOTA_PAGADA_INMUTABLE', 'Una cuota pagada no puede modificarse.')),
    registrarCargo: creado, aprobarCargo: ok, liquidarGarantia: ok
  };
  const auth = (req, _res, next) => { req.usuario = { id: ID, rol: req.get('x-rol-prueba') }; next(); };
  const app = express();
  app.use(express.json());
  app.use('/api/v1', crearRutasContratos({ middlewareAutenticacion: auth, controlador }));
  app.use(manejadorErrores);
  return app.listen(0);
}

const pedir = (server, ruta, rol, { method = 'POST', body } = {}) => fetch(`http://127.0.0.1:${server.address().port}${ruta}`, {
  method,
  headers: { 'content-type': 'application/json', 'x-rol-prueba': rol },
  body: body ? JSON.stringify(body) : undefined
});

test('API de contratos aplica roles a creación, garantía y activación', async () => {
  const server = servidor();
  const contrato = { invitacionId: INVITACION, inicio: '2026-01-01', fin: '2027-01-01', canonMensual: '200.00', montoGarantia: '200.00', diaVencimiento: 10 };
  const garantia = { importe: '200.00', medio: 'TRANSFERENCIA', referencia: 'GAR-1' };
  try {
    assert.equal((await pedir(server, '/api/v1/contratos', 'ARRENDADOR', { body: contrato })).status, 201);
    assert.equal((await pedir(server, '/api/v1/contratos', 'ARRENDATARIO', { body: contrato })).status, 403);
    assert.equal((await pedir(server, `/api/v1/contratos/${ID}/garantia`, 'ARRENDATARIO', { body: garantia })).status, 201);
    assert.equal((await pedir(server, `/api/v1/contratos/${ID}/garantia`, 'ARRENDADOR', { body: garantia })).status, 403);
    assert.equal((await pedir(server, `/api/v1/contratos/${ID}/activar`, 'ARRENDADOR')).status, 200);
    assert.equal((await pedir(server, `/api/v1/contratos/${ID}/activar`, 'ARRENDATARIO')).status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('API devuelve HTTP 409 al intentar modificar una cuota pagada', async () => {
  const server = servidor();
  try {
    const respuesta = await pedir(server, `/api/v1/cuotas/${ID}`, 'ARRENDADOR', { method: 'PATCH', body: { canonBase: '300.00' } });
    assert.equal(respuesta.status, 409);
    assert.equal((await respuesta.json()).codigo, 'CUOTA_PAGADA_INMUTABLE');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Router de propiedades no bloquea rutas posteriores de un arrendatario', async () => {
  const app = express();
  app.use(express.json());
  const authArrendatario = (req, _res, next) => {
    req.usuario = { id: '00000000-0000-4000-8000-000000000002', rol: 'ARRENDATARIO' };
    next();
  };
  const controladorPropiedades = new Proxy({}, { get: () => ((_req, res) => res.json({ exito: true })) });
  const controladorContratos = new Proxy({}, { get: () => ((_req, res) => res.json({ exito: true })) });
  app.use('/api/v1', crearRutasPropiedades({ middlewareAutenticacion: authArrendatario, controlador: controladorPropiedades }));
  app.use('/api/v1', crearRutasContratos({ middlewareAutenticacion: authArrendatario, controlador: controladorContratos }));
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;
    const contrato = await fetch(`${base}/contratos/${ID}/aceptar-condiciones`, { method: 'POST' });
    assert.equal(contrato.status, 200);
    const propiedad = await fetch(`${base}/propiedades`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(propiedad.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Router de invitaciones no autentica solicitudes destinadas a contratos', async () => {
  const app = express();
  app.use(express.json());
  let autenticaciones = 0;
  const auth = (req, _res, next) => {
    autenticaciones += 1;
    req.usuario = { id: ID, rol: 'ARRENDATARIO' };
    next();
  };
  const controladorInvitaciones = new Proxy({}, { get: () => ((_req, res) => res.json({ exito: true })) });
  const controladorContratos = new Proxy({}, { get: () => ((_req, res) => res.json({ exito: true })) });
  app.use('/api/v1', crearRutasInvitaciones({ middlewareAutenticacion: auth, controlador: controladorInvitaciones }));
  app.use('/api/v1', crearRutasContratos({ middlewareAutenticacion: auth, controlador: controladorContratos }));
  const server = app.listen(0);
  try {
    const respuesta = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/contratos/${ID}/aceptar-condiciones`, { method: 'POST' });
    assert.equal(respuesta.status, 200);
    assert.equal(autenticaciones, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
