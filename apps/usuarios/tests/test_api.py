import os, uuid
os.environ.setdefault("INTERNAL_IDENTITY_SECRET", "rentify-test-internal-secret-32-bytes-minimum")
os.environ.setdefault("IDENTITY_UUID_NAMESPACE", "2dcad73d-958b-4f73-b6ee-fd30184684f0")
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://unused:unused@localhost/unused")
from fastapi.testclient import TestClient
from app.config import Settings
from app.domain.entities import PerfilUsuario
from app.main import crear_app
from test_security import headers

class Servicio:
    def obtener(self, user_id, subject, correo=None, capacidades=()): return PerfilUsuario(user_id, subject, correo=correo, capacidades=tuple(capacidades))
    def actualizar(self, user_id, subject, cambios, correo=None, capacidades=()): return PerfilUsuario(user_id, subject, **cambios, correo=correo, capacidades=tuple(capacidades))
    def resolver_arrendatario(self, correo):
        return PerfilUsuario(uuid.UUID("00000000-0000-4000-8000-000000000099"), "auth0|tenant", nombre="Ada", apellido="Lovelace", correo=correo, capacidades=("ARRENDATARIO",)) if correo == "tenant@example.test" else None

def test_consulta_y_actualiza_solo_perfil_actual():
    app = crear_app(Settings(), Servicio(), lambda: True); client = TestClient(app)
    assert client.get("/api/v1/usuarios/me", headers=headers(path="/api/v1/usuarios/me")).status_code == 200
    response = client.patch("/api/v1/usuarios/me", headers=headers(method="PATCH", path="/api/v1/usuarios/me"), json={"nombre": "Ada"})
    assert response.status_code == 200 and response.json()["nombre"] == "Ada"
    assert client.patch("/api/v1/usuarios/me", headers=headers(method="PATCH", path="/api/v1/usuarios/me"), json={"admin": True}).status_code == 422

def test_resuelve_arrendatario_por_correo_exacto_solo_para_arrendador():
    app = crear_app(Settings(), Servicio(), lambda: True); client = TestClient(app); path = "/api/v1/usuarios/resolver-arrendatario"
    permitido = client.post(path, headers=headers(method="POST", path=path, capabilities=("ARRENDADOR",)), json={"correo": "Tenant@Example.test"})
    assert permitido.status_code == 200 and permitido.json()["nombre"] == "Ada"
    assert client.post(path, headers=headers(method="POST", path=path), json={"correo": "tenant@example.test"}).status_code == 403
    assert client.post(path, headers=headers(method="POST", path=path, capabilities=("ARRENDADOR",)), json={"correo": "missing@example.test"}).status_code == 404
