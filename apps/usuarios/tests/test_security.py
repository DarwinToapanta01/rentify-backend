import hashlib, hmac, json, os, time, uuid
import pytest
from pathlib import Path
os.environ.setdefault("INTERNAL_IDENTITY_SECRET", "rentify-test-internal-secret-32-bytes-minimum")
os.environ.setdefault("IDENTITY_UUID_NAMESPACE", "2dcad73d-958b-4f73-b6ee-fd30184684f0")
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://unused:unused@localhost/unused")
from fastapi import FastAPI, Depends
from fastapi.testclient import TestClient
from app.presentation.security import VerificadorContexto

SECRET = os.environ["INTERNAL_IDENTITY_SECRET"]
NAMESPACE = uuid.UUID(os.environ["IDENTITY_UUID_NAMESPACE"])

def headers(method="GET", path="/protected", subject="auth0|synthetic", nonce=None, capabilities=("ARRENDATARIO",), verified_email=None):
    timestamp = int(time.time() * 1000); user_id = uuid.uuid5(NAMESPACE, subject); nonce = nonce or str(uuid.uuid4())
    capabilities_text = ",".join(sorted(capabilities)); canonical = "\n".join((method, path, str(user_id), capabilities_text, str(timestamp), subject, nonce))
    result = {"x-rentify-user-id": str(user_id), "x-rentify-capabilities": capabilities_text, "x-rentify-context-timestamp": str(timestamp),
            "x-rentify-external-subject": subject, "x-rentify-context-nonce": nonce,
            "x-rentify-context-signature": ""}
    if verified_email is not None:
        verified_email = verified_email.strip().lower(); canonical += "\n" + verified_email; result["x-rentify-verified-email"] = verified_email
    result["x-rentify-context-signature"] = hmac.new(SECRET.encode(), canonical.encode(), hashlib.sha256).hexdigest()
    return result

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

def test_contexto_onboarding_no_autoriza_otras_rutas():
    app = FastAPI(); verifier = VerificadorContexto(SECRET, str(NAMESPACE))
    @app.post('/api/v1/usuarios/onboarding')
    def onboarding(identity=Depends(verifier)): return {'ok':True}
    @app.post('/protected')
    def protected(identity=Depends(verifier)): return {'ok':True}
    client = TestClient(app)
    assert client.post('/api/v1/usuarios/onboarding', headers=headers(method='POST', path='/api/v1/usuarios/onboarding', capabilities=('ONBOARDING',))).status_code == 200
    assert client.post('/protected', headers=headers(method='POST', path='/protected', capabilities=('ONBOARDING',))).status_code == 401

def test_verifica_correo_confirmado_dentro_de_la_firma():
    app = FastAPI(); verifier = VerificadorContexto(SECRET, str(NAMESPACE))
    @app.get("/protected")
    def protected(identity=Depends(verifier)): return {"correo": identity.correo_verificado}
    response = TestClient(app).get("/protected", headers=headers(verified_email="Tenant@Example.test"))
    assert response.status_code == 200 and response.json()["correo"] == "tenant@example.test"

def test_acepta_el_mismo_vector_generado_por_node():
    vector_path = next((parent / "packages" / "service-auth" / "test" / "fixtures" / "context-v1.json" for parent in Path(__file__).parents if (parent / "packages" / "service-auth" / "test" / "fixtures" / "context-v1.json").exists()), None)
    if vector_path is None: pytest.skip("fixture Node.js no incluida en la imagen de Usuarios")
    vector = json.loads(vector_path.read_text(encoding="utf-8"))
    app = FastAPI(); verifier = VerificadorContexto(vector["secret"], vector["namespace"], clock=lambda: vector["timestamp"])
    @app.get("/api/v1/usuarios/me")
    def protected(identity=Depends(verifier)): return {"id": str(identity.id)}
    signed = {"x-rentify-user-id": vector["userId"], "x-rentify-capabilities": ",".join(vector["capabilities"]),
        "x-rentify-context-timestamp": str(vector["timestamp"]), "x-rentify-external-subject": vector["subject"],
        "x-rentify-context-nonce": vector["nonce"], "x-rentify-context-signature": vector["signature"]}
    response = TestClient(app).get("/api/v1/usuarios/me?vista=resumen", headers=signed)
    assert response.status_code == 200 and response.json()["id"] == vector["userId"]
