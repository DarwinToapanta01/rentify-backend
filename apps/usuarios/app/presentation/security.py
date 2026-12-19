import hashlib, hmac, time, uuid
from collections import OrderedDict
from dataclasses import dataclass
from fastapi import HTTPException, Request

VALID_CAPABILITIES = {"ARRENDADOR", "ARRENDATARIO", "ONBOARDING"}

@dataclass(frozen=True)
class IdentidadInterna:
    id: uuid.UUID
    capacidades: tuple[str, ...]
    identidad_externa: str
    correo_verificado: str | None = None

class VerificadorContexto:
    def __init__(self, secret: str, namespace: str, max_age_ms: int = 60_000, clock=lambda: int(time.time() * 1000)):
        if len(secret) < 32: raise ValueError("SECRETO_INTERNO_INVALIDO")
        self.secret, self.namespace, self.max_age_ms, self.clock = secret, uuid.UUID(namespace), max_age_ms, clock
        self.nonces: OrderedDict[str, int] = OrderedDict()
    async def __call__(self, request: Request):
        headers = request.headers
        try:
            user_id = uuid.UUID(headers["x-rentify-user-id"]); subject = headers["x-rentify-external-subject"]
            verified_email = headers.get("x-rentify-verified-email")
            capabilities = tuple(sorted(set(filter(None, headers["x-rentify-capabilities"].split(",")))))
            timestamp = int(headers["x-rentify-context-timestamp"]); signature = headers["x-rentify-context-signature"]; nonce = headers["x-rentify-context-nonce"]
            if not capabilities or not set(capabilities) <= VALID_CAPABILITIES or abs(self.clock() - timestamp) > self.max_age_ms: raise ValueError()
            if 'ONBOARDING' in capabilities and (capabilities != ('ONBOARDING',) or request.method != 'POST' or request.url.path != '/api/v1/usuarios/onboarding' or request.url.query): raise ValueError()
            if user_id != uuid.uuid5(self.namespace, subject) or len(subject) > 255 or "\r" in subject or "\n" in subject: raise ValueError()
            if verified_email is not None:
                verified_email = verified_email.strip().lower()
                if len(verified_email) > 254 or not __import__('re').fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", verified_email): raise ValueError()
            uuid.UUID(nonce)
            path = request.url.path + (("?" + request.url.query) if request.url.query else "")
            canonical = "\n".join((request.method.upper(), path, str(user_id), ",".join(capabilities), str(timestamp), subject, nonce))
            if verified_email is not None: canonical += "\n" + verified_email
            expected = hmac.new(self.secret.encode(), canonical.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(signature, expected): raise ValueError()
            now = self.clock()
            while self.nonces and next(iter(self.nonces.values())) < now: self.nonces.popitem(last=False)
            if nonce in self.nonces: raise ValueError()
            self.nonces[nonce] = now + self.max_age_ms
            return IdentidadInterna(user_id, capabilities, subject, verified_email)
        except (KeyError, ValueError, TypeError):
            raise HTTPException(status_code=401, detail={"codigo": "CONTEXTO_INTERNO_INVALIDO", "mensaje": "Contexto interno ausente, inválido o repetido."})

class VerificadorServicio:
    def __init__(self, secret, max_age_ms=60000, clock=lambda: int(time.time() * 1000)):
        self.secret, self.max_age_ms, self.clock = secret, max_age_ms, clock
        self.nonces = {}

    async def __call__(self, request: Request):
        try:
            headers = request.headers
            timestamp = int(headers['x-rentify-service-timestamp'])
            nonce = headers['x-rentify-service-nonce']
            now = self.clock()
            if not self.secret or len(self.secret) < 32 or request.method != 'GET' or headers['x-rentify-service'] != 'arrendamientos' or abs(now - timestamp) > self.max_age_ms:
                raise ValueError()
            if str(uuid.UUID(nonce)) != nonce:
                raise ValueError()
            path = request.url.path + ('?' + request.url.query if request.url.query else '')
            canonical = '\n'.join(('arrendamientos', 'GET', path, str(timestamp), nonce))
            expected = hmac.new(self.secret.encode(), canonical.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(headers['x-rentify-service-signature'], expected):
                raise ValueError()
            self.nonces = {value: expires for value, expires in self.nonces.items() if expires >= now}
            if nonce in self.nonces:
                raise ValueError()
            self.nonces[nonce] = timestamp + self.max_age_ms
        except (KeyError, ValueError, TypeError):
            raise HTTPException(status_code=401, detail={'codigo': 'SERVICIO_NO_AUTORIZADO'})
