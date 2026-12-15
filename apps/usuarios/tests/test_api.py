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
    def obtener(self, user_id, subject): return PerfilUsuario(user_id, subject)
    def actualizar(self, user_id, subject, cambios): return PerfilUsuario(user_id, subject, **cambios)

def test_consulta_y_actualiza_solo_perfil_actual():
    app = crear_app(Settings(), Servicio(), lambda: True); client = TestClient(app)
    assert client.get("/api/v1/usuarios/me", headers=headers(path="/api/v1/usuarios/me")).status_code == 200
    response = client.patch("/api/v1/usuarios/me", headers=headers(method="PATCH", path="/api/v1/usuarios/me"), json={"nombre": "Ada"})
    assert response.status_code == 200 and response.json()["nombre"] == "Ada"
    assert client.patch("/api/v1/usuarios/me", headers=headers(method="PATCH", path="/api/v1/usuarios/me"), json={"admin": True}).status_code == 422
