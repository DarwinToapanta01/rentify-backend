from uuid import UUID
from app.application.ports import RepositorioUsuarios

class GestionarPerfil:
    def __init__(self, repositorio: RepositorioUsuarios): self.repositorio = repositorio
    def obtener(self, usuario_id: UUID, identidad_externa: str): return self.repositorio.obtener_o_crear(usuario_id, identidad_externa)
    def actualizar(self, usuario_id: UUID, identidad_externa: str, cambios: dict): return self.repositorio.actualizar(usuario_id, identidad_externa, cambios)
