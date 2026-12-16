import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { crearMiddlewareContextoInterno } from '@rentify/service-auth';
import { crearAplicacion } from '../../propiedades/src/presentacion/http/crearAplicacion.js';
import { crearApp } from '../src/app.js';

const secreto = 'rentify-test-internal-secret-32-bytes-minimum';

async function escuchar(app) {
  const servidor = app.listen(0);
  await once(servidor, 'listening');
  return servidor;
}

test('Gateway firma ARRENDADOR para Propiedades y no eleva ARRENDATARIO', async (t) => {
  const propiedades = crearAplicacion({
    casoUso: { listar: async () => [] },
    autenticar: crearMiddlewareContextoInterno({ secret: secreto }),
    serviceName: 'propiedades',
    version: 'test'
  });
  const servidorPropiedades = await escuchar(propiedades);
  t.after(() => servidorPropiedades.close());

  const verificador = {
    verificar: async (token) => ({
      sub: `auth0|${token}`,
      'https://rentify.app/roles': [token === 'arrendador' ? 'ARRENDADOR' : 'ARRENDATARIO']
    })
  };
  const config = {
    claimsNamespace: 'https://rentify.app',
    internalSecret: secreto,
    identityNamespace: '2dcad73d-958b-4f73-b6ee-fd30184684f0',
    usuariosUrl: 'http://usuarios.invalid',
    propiedadesUrl: `http://127.0.0.1:${servidorPropiedades.address().port}`,
    arrendamientosUrl: 'http://arrendamientos.invalid',
    finanzasUrl: 'http://finanzas.invalid',
    timeoutMs: 500
  };
  const servidorGateway = await escuchar(crearApp({ verificador, config }));
  t.after(() => servidorGateway.close());
  const url = `http://127.0.0.1:${servidorGateway.address().port}/api/v1/propiedades`;

  const propietario = await fetch(url, { headers: { authorization: 'Bearer arrendador' } });
  assert.equal(propietario.status, 200);
  assert.deepEqual((await propietario.json()).datos, []);

  const arrendatario = await fetch(url, { headers: { authorization: 'Bearer arrendatario' } });
  assert.equal(arrendatario.status, 403);
  assert.equal((await arrendatario.json()).codigo, 'ACCESO_DENEGADO');
});
