import { createRemoteJWKSet, jwtVerify } from 'jose';

export class VerificadorAuth0 {
  constructor({ issuer, audience, jwks } = {}) { this.issuer = issuer?.endsWith('/') ? issuer : issuer ? `${issuer}/` : undefined; this.audience = audience; this.jwks = jwks; }
  async verificar(token) {
    if (!this.issuer || !this.audience) throw Object.assign(new Error('Auth0 no configurado.'), { codigo: 'AUTH0_NO_CONFIGURADO' });
    const url = new URL('.well-known/jwks.json', this.issuer);
    if (url.protocol !== 'https:') throw Object.assign(new Error('El issuer debe usar HTTPS.'), { codigo: 'AUTH0_NO_CONFIGURADO' });
    const { payload } = await jwtVerify(token, this.jwks ??= createRemoteJWKSet(url), { issuer: this.issuer, audience: this.audience, algorithms: ['RS256'] });
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('Token sin sujeto.');
    return payload;
  }
}
