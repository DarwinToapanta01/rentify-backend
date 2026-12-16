import assert from 'node:assert/strict';
import test from 'node:test';

test('Auth0 solicita audience del Gateway y no expone endpoint de token al navegador', async () => {
  process.env.AUTH0_DOMAIN = 'https://tenant.example.auth0.com';
  process.env.AUTH0_CLIENT_ID = 'synthetic-client';
  process.env.AUTH0_CLIENT_SECRET = 'synthetic-secret';
  process.env.AUTH0_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.AUTH0_AUDIENCE = 'https://api.rentify.local';
  const { auth0Options } = await import('../lib/auth0.js');
  assert.equal(auth0Options.enableAccessTokenEndpoint, false);
  assert.match(auth0Options.authorizationParameters.scope, /openid/);
  assert.equal(auth0Options.authorizationParameters.audience, 'https://api.rentify.local');
});
