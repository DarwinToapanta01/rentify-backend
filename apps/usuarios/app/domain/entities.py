from dataclasses import dataclass
from uuid import UUID

@dataclass(frozen=True)
class PerfilUsuario:
    id: UUID
    identidad_externa: str
    nombre: str | None = None
    apellido: str | None = None
    celular: str | None = None
    correo: str | None = None
    capacidades: tuple[str, ...] = ()
