from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from app.domain.entities import PerfilUsuario
from app.infrastructure.models import UsuarioModel, PerfilContractualModel
from app.infrastructure.contractual_crypto import cifrar_identificacion, descifrar_identificacion
from app.domain.identificacion import identificacion_valida

class IdentificacionInvalida(Exception):
    pass

def entidad(modelo):
    return PerfilUsuario(id=modelo.id, identidad_externa=modelo.identidad_externa, nombre=modelo.nombre, apellido=modelo.apellido, celular=modelo.celular, correo=modelo.correo, capacidades=tuple(modelo.capacidades or ()))

class RepositorioUsuariosSqlAlchemy:
    def __init__(self, sesiones): self.sesiones = sesiones
    def obtener_o_crear(self, usuario_id, identidad_externa, correo=None, capacidades=()):
        with self.sesiones.begin() as sesion:
            existente = sesion.scalar(select(UsuarioModel).where(UsuarioModel.id == usuario_id))
            if existente:
                if existente.identidad_externa != identidad_externa: raise ValueError("IDENTIDAD_NO_COINCIDE")
                if correo is not None: existente.correo = correo.strip().lower()
                existente.capacidades = list(capacidades)
                sesion.flush()
                return entidad(existente)
            modelo = UsuarioModel(id=usuario_id, identidad_externa=identidad_externa, correo=correo.strip().lower() if correo else None, capacidades=list(capacidades)); sesion.add(modelo)
            try: sesion.flush()
            except IntegrityError as error: raise ValueError("IDENTIDAD_YA_ASOCIADA") from error
            return entidad(modelo)
    def actualizar(self, usuario_id, identidad_externa, cambios, correo=None, capacidades=()):
        self.obtener_o_crear(usuario_id, identidad_externa, correo, capacidades)
        with self.sesiones.begin() as sesion:
            modelo = sesion.get(UsuarioModel, usuario_id)
            if modelo.identidad_externa != identidad_externa: raise ValueError("IDENTIDAD_NO_COINCIDE")
            for campo, valor in cambios.items(): setattr(modelo, campo, valor)
            sesion.flush(); return entidad(modelo)
    def resolver_arrendatario(self, correo):
        with self.sesiones() as sesion:
            modelo = sesion.scalar(select(UsuarioModel).where(UsuarioModel.correo == correo.strip().lower()))
            return entidad(modelo) if modelo and "ARRENDATARIO" in (modelo.capacidades or ()) else None

    def perfil_contractual(self, usuario_id, key, cambios=None):
        with self.sesiones.begin() as sesion:
            perfil = sesion.get(PerfilContractualModel, usuario_id)
            if perfil is None and cambios is None:
                return {"completo": False}
            if perfil is None:
                perfil = PerfilContractualModel(usuario_id=usuario_id)
                sesion.add(perfil)
            numero = descifrar_identificacion(perfil.numero_documento_cifrado, usuario_id, key) if perfil.numero_documento_cifrado else None
            if cambios is not None:
                nuevo_numero = cambios.get('numero_identificacion', numero)
                nuevo_tipo = cambios.get('tipo_documento', perfil.tipo_documento)
                nuevo_pais = cambios.get('pais_emisor', perfil.pais_emisor)
                if nuevo_numero and not identificacion_valida(nuevo_tipo, nuevo_pais, nuevo_numero):
                    raise IdentificacionInvalida('La cédula ecuatoriana debe tener 10 dígitos y un dígito verificador válido.')
                for campo, valor in cambios.items():
                    if campo == 'numero_identificacion':
                        perfil.numero_documento_cifrado = cifrar_identificacion(valor, usuario_id, key) if valor else None
                    else:
                        setattr(perfil, campo, valor)
                sesion.flush()
                sesion.refresh(perfil)
            numero = descifrar_identificacion(perfil.numero_documento_cifrado, usuario_id, key) if perfil.numero_documento_cifrado else None
            campos = ('tipo_documento', 'pais_emisor', 'domicilio', 'ciudad', 'provincia', 'pais')
            resultado = {campo: getattr(perfil, campo) for campo in campos}
            resultado.update(identificacion_enmascarada=('••••' + numero[-4:]) if numero else None,
                             actualizado_en=perfil.actualizado_en,
                             completo=bool(all(resultado.values()) and identificacion_valida(perfil.tipo_documento, perfil.pais_emisor, numero)))
            return resultado

    def snapshot_contractual(self, usuario_id, key):
        with self.sesiones() as sesion:
            usuario = sesion.get(UsuarioModel, usuario_id)
            perfil = sesion.get(PerfilContractualModel, usuario_id)
            if usuario is None or perfil is None:
                return None
            numero = descifrar_identificacion(perfil.numero_documento_cifrado, usuario_id, key) if perfil.numero_documento_cifrado else None
            if numero and not identificacion_valida(perfil.tipo_documento, perfil.pais_emisor, numero):
                numero = None
            return {'nombre': usuario.nombre, 'apellido': usuario.apellido, 'tipoDocumento': perfil.tipo_documento, 'numeroIdentificacion': numero}
