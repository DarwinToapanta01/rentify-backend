import { CompactEncrypt } from 'jose';
import { CifradorCredencialInvitacion } from '../../aplicacion/puertos/CifradorCredencialInvitacion.js';

export class CifradorCredencialInvitacionJWE extends CifradorCredencialInvitacion {
  constructor({ claveBase64Url, keyId }) {
    super();
    if (!/^[A-Za-z0-9_-]{43}$/.test(claveBase64Url ?? '')) {
      throw new Error('CONFIGURACION_JWE_CLAVE_INVALIDA');
    }
    const clave = Buffer.from(claveBase64Url, 'base64url');
    if (clave.length !== 32 || clave.toString('base64url') !== claveBase64Url) {
      throw new Error('CONFIGURACION_JWE_CLAVE_INVALIDA');
    }
    if (!keyId?.trim() || keyId.length > 128) throw new Error('CONFIGURACION_JWE_KEY_ID_INVALIDA');
    this.clave = new Uint8Array(clave);
    this.keyId = keyId.trim();
  }

  async cifrar(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 512) {
      throw new Error('CREDENCIAL_INVITACION_INVALIDA');
    }
    const value = await new CompactEncrypt(new TextEncoder().encode(token))
      .setProtectedHeader({ alg: 'dir', enc: 'A256GCM', kid: this.keyId })
      .encrypt(this.clave);
    return { format: 'compact-jwe', keyId: this.keyId, value };
  }
}
