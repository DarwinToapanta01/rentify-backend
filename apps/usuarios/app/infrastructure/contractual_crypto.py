import base64
import binascii
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class CifradoNoDisponible(Exception):
    pass


def _aes(key):
    try:
        raw = base64.b64decode(key or '', validate=True)
        if len(raw) != 32:
            raise ValueError()
        return AESGCM(raw)
    except (ValueError, binascii.Error):
        raise CifradoNoDisponible('Clave de perfil contractual no configurada o inválida') from None


def cifrar_identificacion(value, user_id, key):
    nonce = os.urandom(12)
    return b'\x01' + nonce + _aes(key).encrypt(nonce, value.encode('utf-8'), str(user_id).encode('ascii'))


def descifrar_identificacion(value, user_id, key):
    if len(value) < 30 or value[0] != 1:
        raise ValueError('Identificación cifrada inválida')
    return _aes(key).decrypt(value[1:13], value[13:], str(user_id).encode('ascii')).decode('utf-8')
