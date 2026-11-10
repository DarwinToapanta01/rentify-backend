import { createRemoteJWKSet, jwtVerify } from 'jose';

export class VerificadorTokenAuth0 {
  constructor({ emisor = process.env.AUTH0_ISSUER_BASE_URL ?? process.env.OIDC_ISSUER, audiencia = process.env.AUTH0_AUDIENCE ?? process.env.OIDC_AUDIENCE, espacioClaims = process.env.AUTH0_CLAIMS_NAMESPACE ?? 'https://rentify.app', conjuntoClaves } = {}) {
    this.emisor = emisor?.endsWith('/') ? emisor : emisor ? `${emisor}/` : undefined;
    this.audiencia = audiencia;
    this.espacioClaims = espacioClaims.replace(/\/$/, '');
    this.conjuntoClaves = conjuntoClaves;
  }

  obtenerConjuntoClaves() {
    if (this.conjuntoClaves) return this.conjuntoClaves;
    if (!this.emisor || !this.audiencia) {
      const error = new Error('Faltan AUTH0_ISSUER_BASE_URL y AUTH0_AUDIENCE.');
      error.codigo = 'AUTH0_NO_CONFIGURADO';
      throw error;
    }
    const url = new URL('.well-known/jwks.json', this.emisor);
    if (url.protocol !== 'https:') {
      const error = new Error('El emisor de Auth0 debe usar HTTPS.');
      error.codigo = 'AUTH0_NO_CONFIGURADO';
      throw error;
    }
    this.conjuntoClaves = createRemoteJWKSet(url);
    return this.conjuntoClaves;
  }

  async verificar(token) {
    if (!token) throw new Error('Token ausente.');
    const { payload } = await jwtVerify(token, this.obtenerConjuntoClaves(), {
      issuer: this.emisor,
      audience: this.audiencia,
      algorithms: ['RS256']
    });
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('Token sin sujeto.');
    const claim = (nombre) => payload[`${this.espacioClaims}/${nombre}`] ?? payload[nombre];
    return {
      identidadExterna: payload.sub,
      correo: typeof claim('email') === 'string' ? claim('email').trim().toLowerCase() : null,
      correoVerificado: claim('email_verified') === true,
      nombre: typeof claim('given_name') === 'string' ? claim('given_name') : null,
      apellido: typeof claim('family_name') === 'string' ? claim('family_name') : null,
      claims: payload
    };
  }
}
