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

def test_perfil_contractual_persistido_cifrado_y_aislado():
    import base64
    from sqlalchemy import text
    from app.infrastructure.database import crear_sesiones
    from app.infrastructure.repository import RepositorioUsuariosSqlAlchemy
    from app.application.services import GestionarPerfil
    engine, sesiones = crear_sesiones(url)
    repo = RepositorioUsuariosSqlAlchemy(sesiones)
    servicio = GestionarPerfil(repo)
    first, second = uuid.uuid4(), uuid.uuid4()
    key = base64.b64encode(os.urandom(32)).decode()
    datos = {'tipo_documento':'PASAPORTE','numero_identificacion':'TEST123456','pais_emisor':'EC','domicilio':'Dirección de prueba','ciudad':'Quito','provincia':'Pichincha','pais':'EC'}
    resultado = servicio.perfil_contractual(first, 'auth0|test-first', key, datos)
    assert resultado['completo'] and resultado['identificacion_enmascarada'].endswith('3456')
    with engine.connect() as conexion:
        cifrado = conexion.execute(text('SELECT numero_documento_cifrado FROM perfil_contractual WHERE usuario_id = :id'), {'id':first}).scalar_one()
        assert b'TEST123456' not in bytes(cifrado)
    assert servicio.perfil_contractual(second, 'auth0|test-second', key)['completo'] is False
    servicio.perfil_contractual(first, 'auth0|test-first', key, {'ciudad':'Cuenca'})
    assert servicio.perfil_contractual(first, 'auth0|test-first', key)['ciudad'] == 'Cuenca'
    from app.infrastructure.repository import IdentificacionInvalida
    with pytest.raises(IdentificacionInvalida):
        servicio.perfil_contractual(first, 'auth0|test-first', key, {'tipo_documento':'CEDULA', 'pais_emisor':'EC'})
    assert servicio.perfil_contractual(first, 'auth0|test-first', key)['tipo_documento'] == 'PASAPORTE'
    with pytest.raises(ValueError, match='IDENTIDAD_NO_COINCIDE'):
        servicio.perfil_contractual(first, 'auth0|attacker', key)
