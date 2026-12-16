from pydantic import BaseModel, ConfigDict, Field, field_validator
from uuid import UUID

class PerfilActualizar(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre: str | None = Field(default=None, min_length=1, max_length=100)
    apellido: str | None = Field(default=None, min_length=1, max_length=100)
    celular: str | None = Field(default=None, min_length=7, max_length=30, pattern=r"^\+?[0-9 ()-]+$")

class PerfilRespuesta(BaseModel):
    id: UUID
    nombre: str | None
    apellido: str | None
    celular: str | None
    capacidades: tuple[str, ...]

class ResolverArrendatario(BaseModel):
    model_config = ConfigDict(extra="forbid")
    correo: str = Field(min_length=3, max_length=254)
    @field_validator("correo")
    @classmethod
    def validar_correo(cls, valor):
        import re
        normalizado = valor.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalizado): raise ValueError("correo inválido")
        return normalizado

class ArrendatarioRespuesta(BaseModel):
    id: UUID
    nombre: str | None
    apellido: str | None
