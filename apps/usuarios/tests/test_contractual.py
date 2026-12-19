import base64
import uuid
import pytest
from cryptography.exceptions import InvalidTag
from fastapi.testclient import TestClient
from test_api import Servicio
from app.infrastructure.contractual_crypto import cifrar_identificacion, descifrar_identificacion, CifradoNoDisponible
from app.config import Settings
from app.main import crear_app
from test_security import headers

KEY = base64.b64encode(bytes(range(32))).decode()
PATH = '/api/v1/usuarios/me/perfil-contractual'

def test_cifrado_autenticado_y_clave():
    user = uuid.uuid4()
    valor = 'TEST123456'
    encrypted = cifrar_identificacion(valor, user, KEY)
    assert valor.encode() not in encrypted
    assert descifrar_identificacion(encrypted, user, KEY) == valor
    with pytest.raises(InvalidTag):
        descifrar_identificacion(encrypted, uuid.uuid4(), KEY)
    with pytest.raises(CifradoNoDisponible):
        cifrar_identificacion(valor, user, 'invalid')

class ServicioContractual(Servicio):
    def __init__(self): self.profiles = {}
    def perfil_contractual(self, user_id, subject, key, cambios=None, correo=None, capacidades=()):
        if cambios is not None:
            self.profiles.setdefault(user_id, {}).update(cambios)
        data = self.profiles.get(user_id, {}).copy()
        number = data.pop('numero_identificacion', None)
        data['identificacion_enmascarada'] = '••••' + number[-4:] if number else None
        data['completo'] = bool(number and all(data.get(x) for x in ('tipo_documento','pais_emisor','domicilio','ciudad','provincia','pais')))
        return data

def test_api_autorizacion_validacion_y_mascara():
    client = TestClient(crear_app(Settings(), ServicioContractual(), lambda: True))
    assert client.get(PATH).status_code == 401
    assert client.patch(PATH, json={}).status_code == 401
    assert client.get(PATH, headers=headers(path=PATH)).json()['completo'] is False
    response = client.patch(PATH, headers=headers(method='PATCH', path=PATH), json={'tipo_documento':'PASAPORTE','numero_identificacion':'TEST123456','pais_emisor':'EC','domicilio':'Direccion de prueba','ciudad':'Quito','provincia':'Pichincha','pais':'EC'})
    assert response.status_code == 200
    assert response.json()['completo'] is True
    assert 'TEST123456' not in response.text
    assert client.patch(PATH, headers=headers(method='PATCH', path=PATH), json={'tipo_documento':'INVALIDO'}).status_code == 422
    assert client.patch(PATH, headers=headers(method='PATCH', path=PATH), json={'usuario_id':str(uuid.uuid4())}).status_code == 422


def test_snapshot_contractual_exige_identidad_de_servicio():
    import hashlib, hmac, time
    secret = 'test-only-service-secret-for-contracts'
    user_id = uuid.uuid4()
    path = f'/interno/v1/usuarios/{user_id}/snapshot-contractual'
    class ServicioSnapshot(Servicio):
        def snapshot_contractual(self, usuario_id, key):
            assert usuario_id == user_id
            return {'nombre': 'Ana', 'apellido': 'Prueba', 'tipoDocumento': 'PASAPORTE', 'numeroIdentificacion': 'TEST-123'}
    client = TestClient(crear_app(Settings(contract_service_secret=secret), ServicioSnapshot(), lambda: True))
    assert client.get(path).status_code == 401
    assert client.get(path, headers=headers(path=path)).status_code == 401
    timestamp, nonce = str(int(time.time() * 1000)), str(uuid.uuid4())
    canonical = '\n'.join(('arrendamientos', 'GET', path, timestamp, nonce))
    signed = {'x-rentify-service': 'arrendamientos', 'x-rentify-service-timestamp': timestamp, 'x-rentify-service-nonce': nonce,
              'x-rentify-service-signature': hmac.new(secret.encode(), canonical.encode(), hashlib.sha256).hexdigest()}
    assert client.get(path.replace(str(user_id), str(uuid.uuid4())), headers=signed).status_code == 401
    response = client.get(path, headers=signed)
    assert response.status_code == 200
    assert response.json()['datos']['numeroIdentificacion'] == 'TEST-123'
    assert response.headers['cache-control'] == 'private, no-store'
    assert client.get(path, headers=signed).status_code == 401
