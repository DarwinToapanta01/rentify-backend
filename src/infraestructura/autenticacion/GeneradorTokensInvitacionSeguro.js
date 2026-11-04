import { createHash, randomBytes } from 'node:crypto';
import { GeneradorTokensInvitacion } from '../../aplicacion/puertos/GeneradorTokensInvitacion.js';

export class GeneradorTokensInvitacionSeguro extends GeneradorTokensInvitacion {
  generar() {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: this.hashear(token) };
  }

  hashear(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 512) {
      return createHash('sha256').update('token-invalido').digest('hex');
    }
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
