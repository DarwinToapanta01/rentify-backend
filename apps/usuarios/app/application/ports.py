from typing import Protocol
from uuid import UUID
from app.domain.entities import PerfilUsuario

class RepositorioUsuarios(Protocol):
    def obtener_o_crear(self, usuario_id: UUID, identidad_externa: str) -> PerfilUsuario: ...
    def actualizar(self, usuario_id: UUID, identidad_externa: str, cambios: dict) -> PerfilUsuario: ...
