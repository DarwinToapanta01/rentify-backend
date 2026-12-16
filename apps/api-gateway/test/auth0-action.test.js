import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

async function ejecutarAction(roles) {
  const codigo = await readFile(new URL('../../../auth0/actions/agregarClaimsRentify.js', import.meta.url), 'utf8');
  const sandbox = { exports: {} };
  vm.runInNewContext(codigo, sandbox, { filename: 'agregarClaimsRentify.js' });
  const claims = new Map();
  let modificoIdToken = false;
  await sandbox.exports.onExecutePostLogin({
    user: { email: 'synthetic@example.test', email_verified: true },
    ...(roles === undefined ? {} : { authorization: { roles } })
  }, {
    accessToken: { setCustomClaim: (nombre, valor) => claims.set(nombre, valor) },
    idToken: { setCustomClaim: () => { modificoIdToken = true; } }
  });
  return { claims, modificoIdToken };
}

test('Action copia al access token solo roles Auth0 reconocidos', async () => {
  const { claims, modificoIdToken } = await ejecutarAction(['ARRENDADOR', 'ADMIN', 'arrendatario']);
  assert.deepEqual([...claims.get('https://rentify.app/roles')], ['ARRENDADOR', 'ARRENDATARIO']);
  assert.equal(modificoIdToken, false);
});

test('Action no concede capacidades cuando faltan roles o son incorrectos', async () => {
  const ausentes = await ejecutarAction();
  const incorrectos = await ejecutarAction(['ADMIN', 'PROPIETARIO']);
  assert.deepEqual([...ausentes.claims.get('https://rentify.app/roles')], []);
  assert.deepEqual([...incorrectos.claims.get('https://rentify.app/roles')], []);
});
