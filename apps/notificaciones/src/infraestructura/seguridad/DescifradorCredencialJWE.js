import { compactDecrypt, decodeProtectedHeader } from 'jose';
import { DescifradorCredencialInvitacion } from '../../aplicacion/puertos/DescifradorCredencialInvitacion.js';
import { ErrorPermanenteEvento } from '../../dominio/errores/ErroresProcesamiento.js';

function decodificarClave(valor) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(valor ?? '')) throw new Error('CONFIGURACION_JWE_CLAVE_INVALIDA');
  const bytes = Buffer.from(valor, 'base64url');
  if (bytes.length !== 32 || bytes.toString('base64url') !== valor) throw new Error('CONFIGURACION_JWE_CLAVE_INVALIDA');
  return new Uint8Array(bytes);
}

export class DescifradorCredencialJWE extends DescifradorCredencialInvitacion {
  constructor({ claves }) {
    super();
    if (!claves || typeof claves !== 'object' || Array.isArray(claves) || !Object.keys(claves).length) {
      throw new Error('CONFIGURACION_JWE_KEYRING_INVALIDA');
    }
    this.claves = new Map(Object.entries(claves).map(([keyId, valor]) => {
      if (!keyId.trim() || keyId.length > 128) throw new Error('CONFIGURACION_JWE_KEY_ID_INVALIDA');
      return [keyId, decodificarClave(valor)];
    }));
  }

  async descifrar(credencial) {
    try {
      if (credencial?.format !== 'compact-jwe' || typeof credencial.value !== 'string') throw new Error('FORMATO');
      const cabecera = decodeProtectedHeader(credencial.value);
      if (cabecera.alg !== 'dir' || cabecera.enc !== 'A256GCM' || cabecera.kid !== credencial.keyId) throw new Error('CABECERA');
      const clave = this.claves.get(cabecera.kid);
      if (!clave) throw new Error('KID_DESCONOCIDO');
      const resultado = await compactDecrypt(credencial.value, clave, {
        keyManagementAlgorithms: ['dir'],
        contentEncryptionAlgorithms: ['A256GCM']
      });
      let token;
      try {
        token = new TextDecoder('utf-8', { fatal: true }).decode(resultado.plaintext);
      } finally {
        resultado.plaintext.fill(0);
      }
      if (token.length < 32 || token.length > 512) throw new Error('CONTENIDO');
      return token;
    } catch (error) {
      if (error instanceof ErrorPermanenteEvento) throw error;
      const codigo = error?.message === 'KID_DESCONOCIDO' ? 'JWE_CLAVE_DESCONOCIDA' : 'JWE_INVALIDO';
      throw new ErrorPermanenteEvento(codigo, { cause: error });
    }
  }
}
