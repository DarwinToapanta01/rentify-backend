import hashlib, hmac, json, os, time, uuid
from pathlib import Path
os.environ.setdefault("INTERNAL_IDENTITY_SECRET", "rentify-test-internal-secret-32-bytes-minimum")
os.environ.setdefault("IDENTITY_UUID_NAMESPACE", "2dcad73d-958b-4f73-b6ee-fd30184684f0")
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://unused:unused@localhost/unused")
from fastapi import FastAPI, Depends
from fastapi.testclient import TestClient
from app.presentation.security import VerificadorContexto

SECRET = os.environ["INTERNAL_IDENTITY_SECRET"]
NAMESPACE = uuid.UUID(os.environ["IDENTITY_UUID_NAMESPACE"])

def headers(method="GET", path="/protected", subject="auth0|synthetic", nonce=None):
    timestamp = int(time.time() * 1000); user_id = uuid.uuid5(NAMESPACE, subject); nonce = nonce or str(uuid.uuid4())
    canonical = "\n".join((method, path, str(user_id), "ARRENDATARIO", str(timestamp), subject, nonce))
    return {"x-rentify-user-id": str(user_id), "x-rentify-capabilities": "ARRENDATARIO", "x-rentify-context-timestamp": str(timestamp),
            "x-rentify-external-subject": subject, "x-rentify-context-nonce": nonce,
            "x-rentify-context-signature": hmac.new(SECRET.encode(), canonical.encode(), hashlib.sha256).hexdigest()}

def test_verifica_contexto_y_rechaza_replay():
    app = FastAPI(); verifier = VerificadorContexto(SECRET, str(NAMESPACE))
    @app.get("/protected")
    def protected(identity=Depends(verifier)): return {"id": str(identity.id)}
    client = TestClient(app); signed = headers()
    assert client.get("/protected", headers=signed).status_code == 200
    assert client.get("/protected", headers=signed).status_code == 401

def test_rechaza_cabeceras_del_navegador_sin_firma():
    app = FastAPI(); verifier = VerificadorContexto(SECRET, str(NAMESPACE))
    @app.get("/protected")
    def protected(identity=Depends(verifier)): return {"ok": True}
    assert TestClient(app).get("/protected", headers={"x-rentify-user-id": str(uuid.uuid4())}).status_code == 401

def test_acepta_el_mismo_vector_generado_por_node():
    vector_path = Path(__file__).parents[3] / "packages" / "service-auth" / "test" / "fixtures" / "context-v1.json"
    vector = json.loads(vector_path.read_text(encoding="utf-8"))
    app = FastAPI(); verifier = VerificadorContexto(vector["secret"], vector["namespace"], clock=lambda: vector["timestamp"])
    @app.get("/api/v1/usuarios/me")
    def protected(identity=Depends(verifier)): return {"id": str(identity.id)}
    signed = {"x-rentify-user-id": vector["userId"], "x-rentify-capabilities": ",".join(vector["capabilities"]),
        "x-rentify-context-timestamp": str(vector["timestamp"]), "x-rentify-external-subject": vector["subject"],
        "x-rentify-context-nonce": vector["nonce"], "x-rentify-context-signature": vector["signature"]}
    response = TestClient(app).get("/api/v1/usuarios/me?vista=resumen", headers=signed)
    assert response.status_code == 200 and response.json()["id"] == vector["userId"]
