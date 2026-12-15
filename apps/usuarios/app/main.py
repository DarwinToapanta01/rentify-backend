from dataclasses import asdict
from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy import text
from app.application.services import GestionarPerfil
from app.config import Settings
from app.infrastructure.database import crear_sesiones
from app.infrastructure.repository import RepositorioUsuariosSqlAlchemy
from app.presentation.schemas import PerfilActualizar, PerfilRespuesta
from app.presentation.security import IdentidadInterna, VerificadorContexto

def crear_app(settings: Settings | None = None, servicio=None, readiness=None):
    settings = settings or Settings()
    if servicio is None:
        engine, sesiones = crear_sesiones(settings.database_url)
        servicio = GestionarPerfil(RepositorioUsuariosSqlAlchemy(sesiones))
        def comprobar_base():
            with engine.connect() as conexion: conexion.execute(text("SELECT 1"))
        readiness = readiness or comprobar_base
    verificar = VerificadorContexto(settings.internal_identity_secret, settings.identity_uuid_namespace, settings.internal_identity_max_age_ms)
    app = FastAPI(title="Rentify Usuarios", version="0.1.0")
    @app.get("/health")
    def health():
        try: readiness and readiness(); return {"status": "ok", "service": "usuarios"}
        except Exception: raise HTTPException(status_code=503, detail="database unavailable")
    @app.get("/api/v1/usuarios/me", response_model=PerfilRespuesta)
    def obtener(identidad: IdentidadInterna = Depends(verificar)):
        return asdict(servicio.obtener(identidad.id, identidad.identidad_externa))
    @app.patch("/api/v1/usuarios/me", response_model=PerfilRespuesta)
    def actualizar(datos: PerfilActualizar, identidad: IdentidadInterna = Depends(verificar)):
        try: return asdict(servicio.actualizar(identidad.id, identidad.identidad_externa, datos.model_dump(exclude_unset=True)))
        except ValueError as error: raise HTTPException(status_code=409, detail={"codigo": str(error)})
    return app

app = crear_app()
