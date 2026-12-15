from pydantic import BaseModel, ConfigDict, Field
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
