from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from app.domain.entities import PerfilUsuario
from app.infrastructure.models import UsuarioModel

def entidad(modelo):
    return PerfilUsuario(id=modelo.id, identidad_externa=modelo.identidad_externa, nombre=modelo.nombre, apellido=modelo.apellido, celular=modelo.celular)

class RepositorioUsuariosSqlAlchemy:
    def __init__(self, sesiones): self.sesiones = sesiones
    def obtener_o_crear(self, usuario_id, identidad_externa):
        with self.sesiones.begin() as sesion:
            existente = sesion.scalar(select(UsuarioModel).where(UsuarioModel.id == usuario_id))
            if existente:
                if existente.identidad_externa != identidad_externa: raise ValueError("IDENTIDAD_NO_COINCIDE")
                return entidad(existente)
            modelo = UsuarioModel(id=usuario_id, identidad_externa=identidad_externa); sesion.add(modelo)
            try: sesion.flush()
            except IntegrityError as error: raise ValueError("IDENTIDAD_YA_ASOCIADA") from error
            return entidad(modelo)
    def actualizar(self, usuario_id, identidad_externa, cambios):
        self.obtener_o_crear(usuario_id, identidad_externa)
        with self.sesiones.begin() as sesion:
            modelo = sesion.get(UsuarioModel, usuario_id)
            if modelo.identidad_externa != identidad_externa: raise ValueError("IDENTIDAD_NO_COINCIDE")
            for campo, valor in cambios.items(): setattr(modelo, campo, valor)
            sesion.flush(); return entidad(modelo)
