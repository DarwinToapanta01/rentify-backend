import json
import pytest
from app.infrastructure.auth0_management import Auth0Management, ManagementNoDisponible

class Response:
    def __init__(self, body): self.body = body
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, _limit): return json.dumps(self.body).encode() if self.body is not None else b''

def test_consulta_y_asignacion_solo_roles_configurados():
    calls = []
    def opener(request, timeout):
        calls.append(request)
        if request.full_url.endswith('/oauth/token'): return Response({'access_token':'token-sintetico'})
        if request.method == 'GET': return Response([{'id':'rol-arrendador'}])
        return Response(None)
    client = Auth0Management('example.auth0.com', 'cliente', 'secreto-sintetico', 'rol-arrendador', 'rol-arrendatario', opener)
    assert client.roles_actuales('auth0|synthetic') == {'ARRENDADOR'}
    client.asignar('auth0|synthetic', 'ARRENDATARIO')
    assert json.loads(calls[-1].data) == {'roles':['rol-arrendatario']}
    with pytest.raises(ValueError): client.asignar('auth0|synthetic', 'ADMIN')

def test_credenciales_ausentes_no_contactan_auth0():
    def fail(*args, **kwargs): pytest.fail('No debe contactar Auth0')
    client = Auth0Management('example.auth0.com', None, None, 'rol-a', 'rol-b', fail)
    with pytest.raises(ManagementNoDisponible): client.roles_actuales('auth0|synthetic')
