from uuid import UUID
from app.application.ports import RepositorioUsuarios

class GestionarPerfil:
    def __init__(self, repositorio: RepositorioUsuarios): self.repositorio = repositorio
    def obtener(self, usuario_id: UUID, identidad_externa: str, correo=None, capacidades=()): return self.repositorio.obtener_o_crear(usuario_id, identidad_externa, correo, capacidades)
    def actualizar(self, usuario_id: UUID, identidad_externa: str, cambios: dict, correo=None, capacidades=()): return self.repositorio.actualizar(usuario_id, identidad_externa, cambios, correo, capacidades)
    def resolver_arrendatario(self, correo: str): return self.repositorio.resolver_arrendatario(correo)
    def perfil_contractual(self, usuario_id, identidad_externa, key, cambios=None, correo=None, capacidades=()):
        self.repositorio.obtener_o_crear(usuario_id, identidad_externa, correo, capacidades)
        return self.repositorio.perfil_contractual(usuario_id, key, cambios)

    def snapshot_contractual(self, usuario_id, key):
        return self.repositorio.snapshot_contractual(usuario_id, key)
