import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAutenticar } from '../../src/presentacion/middlewares/autenticar.js';
import { autorizarRoles } from '../../src/presentacion/middlewares/autorizarRoles.js';
import { ObtenerUsuarioActual } from '../../src/aplicacion/casos-uso/ObtenerUsuarioActual.js';
import { VerificadorTokenAuth0 } from '../../src/infraestructura/autenticacion/VerificadorTokenAuth0.js';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';

const arrendador = {
  id: '00000000-0000-4000-8000-000000000001',
  identidadExterna: 'auth0|abc',
  nombre: 'Ana', apellido: 'Ejemplo', correo: 'ana@example.com', rol: 'ARRENDADOR'
};

function respuestaSimulada() {
  return {
    estado: 200,
    cuerpo: undefined,
    status(estado) { this.estado = estado; return this; },
    json(cuerpo) { this.cuerpo = cuerpo; return this; }
  };
}

test('ObtenerUsuarioActual resuelve la identidad externa y rechaza usuarios no vinculados', async () => {
  const caso = new ObtenerUsuarioActual({ buscarPorIdentidadExterna: async (sub) => sub === 'auth0|abc' ? arrendador : null });
  assert.equal((await caso.ejecutar('auth0|abc')).id, arrendador.id);
  await assert.rejects(() => caso.ejecutar('auth0|otro'), { codigo: 'USUARIO_NO_REGISTRADO' });
});

test('VerificadorTokenAuth0 comprueba firma, emisor, audiencia y expiración', async () => {
  const emisor = 'https://rentify-pruebas.auth0.com/';
  const audiencia = 'https://api.rentify.test';
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = await exportJWK(publicKey);
  jwk.kid = 'clave-pruebas';
  jwk.alg = 'RS256';
  const verificador = new VerificadorTokenAuth0({
    emisor,
    audiencia,
    conjuntoClaves: createLocalJWKSet({ keys: [jwk] })
  });
  const firmar = ({ aud = audiencia, expiracion = '2m' } = {}) => new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
    .setSubject('auth0|abc')
    .setIssuer(emisor)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime(expiracion)
    .sign(privateKey);

  assert.equal((await verificador.verificar(await firmar())).identidadExterna, 'auth0|abc');
  await assert.rejects(() => firmar({ aud: 'audiencia-incorrecta' }).then((token) => verificador.verificar(token)));
  await assert.rejects(() => firmar({ expiracion: 0 }).then((token) => verificador.verificar(token)));
});

test('Auth0 exige Bearer y usa el sub verificado, no datos elegidos por el cliente', async () => {
  const repositorioUsuarios = {
    buscarPorIdentidadExterna: async (sub) => sub === 'auth0|abc' ? arrendador : null,
    buscarPorId: async () => null
  };
  const middleware = crearAutenticar({
    verificador: { verificar: async (token) => {
      assert.equal(token, 'token-firmado');
      return { identidadExterna: 'auth0|abc', claims: { sub: 'auth0|abc' } };
    } },
    repositorioUsuarios,
    obtenerModo: () => 'auth0',
    obtenerEntorno: () => 'production'
  });

  const sinToken = respuestaSimulada();
  await middleware({ get: () => undefined }, sinToken, assert.fail);
  assert.equal(sinToken.estado, 401);

  const req = { get: (nombre) => nombre === 'authorization' ? 'Bearer token-firmado' : undefined };
  let continuo = false;
  await middleware(req, respuestaSimulada(), () => { continuo = true; });
  assert.equal(continuo, true);
  assert.equal(req.usuario.id, arrendador.id);
});

test('El modo de desarrollo se rechaza en producción', async () => {
  const middleware = crearAutenticar({
    repositorioUsuarios: { buscarPorId: async () => arrendador },
    obtenerModo: () => 'desarrollo',
    obtenerEntorno: () => 'production'
  });
  const res = respuestaSimulada();
  await middleware({ get: () => arrendador.id }, res, assert.fail);
  assert.equal(res.estado, 503);
  assert.equal(res.cuerpo.codigo, 'CONFIGURACION_AUTENTICACION_INSEGURA');
});

test('La autorización permite ARRENDADOR y devuelve 403 a ARRENDATARIO', () => {
  const middleware = autorizarRoles('ARRENDADOR');
  let continuo = false;
  middleware({ usuario: arrendador }, respuestaSimulada(), () => { continuo = true; });
  assert.equal(continuo, true);

  const res = respuestaSimulada();
  middleware({ usuario: { ...arrendador, rol: 'ARRENDATARIO' } }, res, assert.fail);
  assert.equal(res.estado, 403);
});
