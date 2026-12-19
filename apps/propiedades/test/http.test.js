import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { crearCabecerasContexto, crearMiddlewareContextoInterno } from '@rentify/service-auth';
import { GestionarPropiedades } from '../src/aplicacion/casos-uso/GestionarPropiedades.js';
import { crearAplicacion } from '../src/presentacion/http/crearAplicacion.js';

const secret = 'rentify-test-internal-secret-32-bytes-minimum';
const propietario = '00000000-0000-4000-8000-000000000001';
const fecha = 1_000_000;

function repositorioMemoria() {
  const propiedades = [];
  return {
    propiedades,
    async crear(propiedad) { const creada = { ...propiedad, id: randomUUID() }; propiedades.push(creada); return creada; },
    async listarPorPropietario(id) { return propiedades.filter(({ propietarioId }) => propietarioId === id); },
    async buscarPropia(id, propietarioId) { return propiedades.find((item) => item.id === id && item.propietarioId === propietarioId) ?? null; }
  };
}

async function conServidor(fn) {
  const repositorio = repositorioMemoria();
  const app = crearAplicacion({ casoUso: new GestionarPropiedades(repositorio),
    autenticar: crearMiddlewareContextoInterno({ secret, reloj: () => fecha }),
    serviceName: 'rentify-propiedades', version: 'test' });
  const servidor = app.listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  try { await fn(`http://127.0.0.1:${servidor.address().port}`, repositorio); }
  finally { await new Promise((resolve) => servidor.close(resolve)); }
}

function headers(method, path, capabilities = ['ARRENDADOR']) {
  return { 'content-type': 'application/json', ...crearCabecerasContexto({ secret, method, path,
    userId: propietario, capabilities, timestamp: fecha }) };
}

test('crea y lista propiedades usando contexto interno firmado', async () => conServidor(async (base) => {
  const path = '/api/v1/propiedades';
  const creada = await fetch(`${base}${path}`, { method: 'POST', headers: headers('POST', path),
    body: JSON.stringify({ nombre: 'Edificio Sol', tipo: 'EDIFICIO', direccion: 'Calle 1' }) });
  assert.equal(creada.status, 201);
  const listado = await fetch(`${base}${path}`, { headers: headers('GET', path) });
  assert.equal(listado.status, 200);
  assert.equal((await listado.json()).datos.length, 1);
}));

test('rechaza acceso directo, firma inválida y capacidad incorrecta', async () => conServidor(async (base) => {
  const path = '/api/v1/propiedades';
  assert.equal((await fetch(`${base}${path}`)).status, 401);
  const alteradas = headers('GET', path); alteradas['x-rentify-context-signature'] = '0'.repeat(64);
  assert.equal((await fetch(`${base}${path}`, { headers: alteradas })).status, 401);
  assert.equal((await fetch(`${base}${path}`, { headers: headers('GET', path, ['ARRENDATARIO']) })).status, 403);
}));

test('valida payload estricto y healthcheck', async () => conServidor(async (base) => {
  const salud = await fetch(`${base}/health`); assert.equal(salud.status, 200);
  const path = '/api/v1/propiedades';
  const respuesta = await fetch(`${base}${path}`, { method: 'POST', headers: headers('POST', path),
    body: JSON.stringify({ nombre: '', tipo: 'FALSO', direccion: 'x', campoExtra: true }) });
  assert.equal(respuesta.status, 400);
  assert.equal((await respuesta.json()).codigo, 'DATOS_INVALIDOS');
}));

test('la consulta contractual exige una credencial de servicio y respeta el propietario', async () => {
  const { crearCabecerasServicio } = await import('@rentify/service-auth');
  const serviceSecret = 'test-only-service-secret-for-contracts';
  const unidadId = randomUUID(), propiedadId = randomUUID();
  const casoUso = new GestionarPropiedades({
    buscarUnidadPropia: async (id, owner) => id === unidadId && owner === propietario ? { propiedadId, codigo: 'A-1', tipo: 'CASA' } : null,
    buscarPropia: async (id, owner) => id === propiedadId && owner === propietario ? { direccion: 'Calle de prueba', descripcion: 'Casa' } : null
  });
  const app = crearAplicacion({ casoUso, autenticar: crearMiddlewareContextoInterno({ secret }), contractServiceSecret: serviceSecret });
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const path = `/interno/v1/propietarios/${propietario}/unidades/${unidadId}/snapshot-contractual`;
    const firmar = path => crearCabecerasServicio({ secret: serviceSecret, path, nonce: randomUUID() });
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await fetch(base + path, { headers: headers('GET', path) })).status, 401);
    const ajeno = path.replace(propietario, randomUUID());
    const firma = firmar(path);
    assert.equal((await fetch(base + ajeno, { headers: firma })).status, 401);
    assert.equal((await fetch(base + ajeno, { headers: firmar(ajeno) })).status, 404);
    const respuesta = await fetch(base + path, { headers: firma });
    assert.equal(respuesta.status, 200);
    assert.equal((await respuesta.json()).datos.unidad.codigo, 'A-1');
    assert.equal((await fetch(base + path, { headers: firma })).status, 401);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
