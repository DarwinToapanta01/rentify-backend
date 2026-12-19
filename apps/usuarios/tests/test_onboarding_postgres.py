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
