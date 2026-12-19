from pydantic import BaseModel, ConfigDict, Field, field_validator
from uuid import UUID
from typing import Literal
from datetime import datetime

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

class PerfilContractualActualizar(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    tipo_documento: Literal['CEDULA', 'PASAPORTE', 'OTRO'] | None = None
    numero_identificacion: str | None = Field(default=None, min_length=1, max_length=64, pattern=r'^[^\x00-\x1f\x7f]+$')
    pais_emisor: str | None = Field(default=None, min_length=1, max_length=100)
    domicilio: str | None = Field(default=None, min_length=1, max_length=250)
    ciudad: str | None = Field(default=None, min_length=1, max_length=100)
    provincia: str | None = Field(default=None, min_length=1, max_length=100)
    pais: str | None = Field(default=None, min_length=1, max_length=100)

class PerfilContractualRespuesta(BaseModel):
    tipo_documento: str | None = None
    identificacion_enmascarada: str | None = None
    pais_emisor: str | None = None
    domicilio: str | None = None
    ciudad: str | None = None
    provincia: str | None = None
    pais: str | None = None
    actualizado_en: datetime | None = None
    completo: bool = False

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
