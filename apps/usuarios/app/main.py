from dataclasses import asdict
from collections import defaultdict, deque
from time import monotonic
from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy import text
from app.application.services import GestionarPerfil
from app.config import Settings
from app.infrastructure.database import crear_sesiones
from app.infrastructure.repository import RepositorioUsuariosSqlAlchemy, IdentificacionInvalida
from app.presentation.schemas import ArrendatarioRespuesta, PerfilActualizar, PerfilRespuesta, ResolverArrendatario, PerfilContractualActualizar, PerfilContractualRespuesta
from app.infrastructure.contractual_crypto import CifradoNoDisponible
from app.presentation.security import IdentidadInterna, VerificadorContexto, VerificadorServicio
from app.infrastructure.onboarding_repository import RepositorioOnboarding, ConflictoRol
from app.infrastructure.auth0_management import Auth0Management, ManagementNoDisponible
from app.application.onboarding import Onboarding
from pydantic import BaseModel, ConfigDict
from typing import Literal
from uuid import UUID
from fastapi import Response

class SeleccionOnboarding(BaseModel):
    model_config = ConfigDict(extra='forbid')
    rol: Literal['ARRENDADOR', 'ARRENDATARIO']

class LimitadorResoluciones:
    def __init__(self, maximo=20, ventana_segundos=60): self.maximo, self.ventana, self.intentos = maximo, ventana_segundos, defaultdict(deque)
    def comprobar(self, usuario_id):
        ahora = monotonic(); historial = self.intentos[str(usuario_id)]
        while historial and historial[0] <= ahora - self.ventana: historial.popleft()
        if len(historial) >= self.maximo: raise HTTPException(status_code=429, detail={"codigo": "LIMITE_BUSQUEDA", "mensaje": "Espere antes de realizar otra búsqueda."})
        historial.append(ahora)

def crear_app(settings: Settings | None = None, servicio=None, readiness=None, onboarding=None):
    settings = settings or Settings()
    if servicio is None:
        engine, sesiones = crear_sesiones(settings.database_url)
        servicio = GestionarPerfil(RepositorioUsuariosSqlAlchemy(sesiones))
        onboarding = onboarding or Onboarding(RepositorioOnboarding(sesiones), Auth0Management(settings.auth0_domain, settings.auth0_management_client_id, settings.auth0_management_client_secret, settings.auth0_role_arrendador_id, settings.auth0_role_arrendatario_id))
        def comprobar_base():
            with engine.connect() as conexion: conexion.execute(text("SELECT 1"))
        readiness = readiness or comprobar_base
    verificar = VerificadorContexto(settings.internal_identity_secret, settings.identity_uuid_namespace, settings.internal_identity_max_age_ms)
    verificar_servicio = VerificadorServicio(settings.contract_service_secret)
    limitar_resoluciones = LimitadorResoluciones()
    app = FastAPI(title="Rentify Usuarios", version="0.1.0")
    @app.get('/interno/v1/usuarios/{usuario_id}/snapshot-contractual', dependencies=[Depends(verificar_servicio)])
    def snapshot_contractual(usuario_id: UUID, response: Response):
        response.headers['Cache-Control'] = 'private, no-store'
        try:
            snapshot = servicio.snapshot_contractual(usuario_id, settings.contractual_profile_key)
        except CifradoNoDisponible:
            raise HTTPException(status_code=503, detail={'codigo': 'CIFRADO_NO_DISPONIBLE'})
        if snapshot is None:
            raise HTTPException(status_code=404, detail={'codigo': 'PERFIL_NO_ENCONTRADO'})
        return {'datos': snapshot}

    @app.get("/health")
    def health():
        try: readiness and readiness(); return {"status": "ok", "service": "usuarios"}
        except Exception: raise HTTPException(status_code=503, detail="database unavailable")
    @app.post('/api/v1/usuarios/onboarding')
    def registrar_onboarding(datos: SeleccionOnboarding, identidad: IdentidadInterna = Depends(verificar)):
        if onboarding is None: raise HTTPException(status_code=503, detail={'codigo':'ONBOARDING_NO_DISPONIBLE'})
        try:
            return {'exito':True, 'datos':onboarding.registrar(identidad.identidad_externa, datos.rol)}
        except ConflictoRol:
            raise HTTPException(status_code=409, detail={'codigo':'ROL_EN_CONFLICTO', 'mensaje':'Ya existe una selección incompatible.'})
        except ManagementNoDisponible:
            raise HTTPException(status_code=503, detail={'codigo':'AUTH0_NO_DISPONIBLE', 'mensaje':'No se pudo confirmar el rol; intente nuevamente.'})
    @app.get("/api/v1/usuarios/me", response_model=PerfilRespuesta)
    def obtener(identidad: IdentidadInterna = Depends(verificar)):
        return asdict(servicio.obtener(identidad.id, identidad.identidad_externa, identidad.correo_verificado, identidad.capacidades))
    @app.patch("/api/v1/usuarios/me", response_model=PerfilRespuesta)
    def actualizar(datos: PerfilActualizar, identidad: IdentidadInterna = Depends(verificar)):
        try: return asdict(servicio.actualizar(identidad.id, identidad.identidad_externa, datos.model_dump(exclude_unset=True), identidad.correo_verificado, identidad.capacidades))
        except ValueError as error: raise HTTPException(status_code=409, detail={"codigo": str(error)})
    @app.get('/api/v1/usuarios/me/perfil-contractual', response_model=PerfilContractualRespuesta)
    def obtener_contractual(identidad: IdentidadInterna = Depends(verificar)):
        try:
            return servicio.perfil_contractual(identidad.id, identidad.identidad_externa, settings.contractual_profile_key, correo=identidad.correo_verificado, capacidades=identidad.capacidades)
        except CifradoNoDisponible:
            raise HTTPException(status_code=503, detail={'codigo':'CIFRADO_NO_DISPONIBLE', 'mensaje':'El servicio de cifrado no está configurado.'})
    @app.patch('/api/v1/usuarios/me/perfil-contractual', response_model=PerfilContractualRespuesta)
    def actualizar_contractual(datos: PerfilContractualActualizar, identidad: IdentidadInterna = Depends(verificar)):
        try:
            return servicio.perfil_contractual(identidad.id, identidad.identidad_externa, settings.contractual_profile_key, datos.model_dump(exclude_unset=True), identidad.correo_verificado, identidad.capacidades)
        except CifradoNoDisponible:
            raise HTTPException(status_code=503, detail={'codigo':'CIFRADO_NO_DISPONIBLE', 'mensaje':'El servicio de cifrado no está configurado.'})
        except IdentificacionInvalida as error:
            raise HTTPException(status_code=422, detail={'codigo':'IDENTIFICACION_INVALIDA', 'mensaje':str(error)})
    @app.post("/api/v1/usuarios/resolver-arrendatario", response_model=ArrendatarioRespuesta)
    def resolver(datos: ResolverArrendatario, identidad: IdentidadInterna = Depends(verificar)):
        if "ARRENDADOR" not in identidad.capacidades: raise HTTPException(status_code=403, detail={"codigo": "ACCESO_DENEGADO", "mensaje": "Operación reservada para arrendadores."})
        limitar_resoluciones.comprobar(identidad.id)
        encontrado = servicio.resolver_arrendatario(datos.correo)
        if encontrado is None: raise HTTPException(status_code=404, detail={"codigo": "ARRENDATARIO_NO_ENCONTRADO", "mensaje": "No existe un arrendatario habilitado con ese correo."})
        return {"id": encontrado.id, "nombre": encontrado.nombre, "apellido": encontrado.apellido}
    return app

app = crear_app()
