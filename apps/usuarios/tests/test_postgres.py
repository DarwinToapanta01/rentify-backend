import os, uuid
import pytest

url = os.getenv("TEST_USERS_DATABASE_URL")
pytestmark = pytest.mark.skipif(not url, reason="TEST_USERS_DATABASE_URL no configurada")

def test_persistencia_autonoma_y_autorizacion_por_identidad():
    assert "test" in url.lower(), "La integración solo puede usar una base identificada como test"
    from app.infrastructure.database import crear_sesiones
    from app.infrastructure.repository import RepositorioUsuariosSqlAlchemy
    repo = RepositorioUsuariosSqlAlchemy(crear_sesiones(url)[1])
    first_id, second_id = uuid.uuid4(), uuid.uuid4()
    first = repo.obtener_o_crear(first_id, "auth0|postgres-first", "first@example.test", ("ARRENDATARIO",))
    assert first.id == first_id
    assert repo.actualizar(first_id, "auth0|postgres-first", {"nombre": "Ada"}, "first@example.test", ("ARRENDATARIO",)).nombre == "Ada"
    assert repo.resolver_arrendatario("FIRST@example.test").id == first_id
    with pytest.raises(ValueError, match="IDENTIDAD_NO_COINCIDE"):
        repo.obtener_o_crear(first_id, "auth0|attacker")
    assert repo.obtener_o_crear(second_id, "auth0|postgres-second").id == second_id
