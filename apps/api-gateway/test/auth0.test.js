import assert from 'node:assert/strict';
import test from 'node:test';
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet } from 'jose';
import { VerificadorAuth0 } from '../src/auth0.js';

test('valida firma RS256, issuer y audience con JOSE/JWKS', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256'); const jwk = await exportJWK(publicKey); jwk.kid = 'test';
  const token = await new SignJWT({ sub: 'auth0|synthetic' }).setProtectedHeader({ alg: 'RS256', kid: 'test' }).setIssuer('https://tenant.test/').setAudience('rentify').setExpirationTime('5m').sign(privateKey);
  const verifier = new VerificadorAuth0({ issuer: 'https://tenant.test/', audience: 'rentify', jwks: createLocalJWKSet({ keys: [jwk] }) });
  assert.equal((await verifier.verificar(token)).sub, 'auth0|synthetic');
  await assert.rejects(() => new VerificadorAuth0({ issuer: 'https://tenant.test/', audience: 'wrong', jwks: createLocalJWKSet({ keys: [jwk] }) }).verificar(token));
});
