import os
import uuid
from concurrent.futures import ThreadPoolExecutor
import pytest

url = os.getenv('TEST_USERS_DATABASE_URL')
pytestmark = pytest.mark.skipif(not url, reason='TEST_USERS_DATABASE_URL no configurada')

def test_reservas_concurrentes():
    assert 'test' in url.lower()
    from app.infrastructure.database import crear_sesiones
    from app.infrastructure.onboarding_repository import RepositorioOnboarding, ConflictoRol
    repo = RepositorioOnboarding(crear_sesiones(url)[1])
    subject = 'auth0|test-' + str(uuid.uuid4())
    def reservar(rol):
        try: return repo.reservar(subject, rol)
        except ConflictoRol: return None
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(reservar, ['ARRENDADOR','ARRENDATARIO']))
    assert sum(item is not None for item in results) == 1
    elegido = next(item for item in results if item)
    with ThreadPoolExecutor(max_workers=2) as pool:
        repetidas = list(pool.map(reservar, [elegido['rol']]*2))
    assert all(item['operacion_id'] == elegido['operacion_id'] for item in repetidas)

def test_endpoint_con_reserva_real_y_auth0_simulado():
    from fastapi.testclient import TestClient
    from test_api import Servicio
    from test_security import headers
    from test_onboarding_service import Auth
    from app.config import Settings
    from app.main import crear_app
    from app.application.onboarding import Onboarding
    from app.infrastructure.database import crear_sesiones
    from app.infrastructure.onboarding_repository import RepositorioOnboarding
    repo = RepositorioOnboarding(crear_sesiones(url)[1])
    auth = Auth()
    client = TestClient(crear_app(Settings(), Servicio(), lambda: True, Onboarding(repo, auth)))
    path = '/api/v1/usuarios/onboarding'
    subject = 'auth0|test-' + str(uuid.uuid4())
    assert client.post(path, json={'rol':'ARRENDADOR'}).status_code == 401
    def post(payload):
        return client.post(path, headers=headers(method='POST', path=path, subject=subject, capabilities=('ONBOARDING',)), json=payload)
    assert post({'rol':'ADMIN'}).status_code == 422
    assert post({'rol':'ARRENDADOR', 'subject':'auth0|other'}).status_code == 422
    assert post({'rol':'ARRENDADOR'}).json()['datos']['estado'] == 'CONFIRMADO'
    assert post({'rol':'ARRENDATARIO'}).status_code == 409
