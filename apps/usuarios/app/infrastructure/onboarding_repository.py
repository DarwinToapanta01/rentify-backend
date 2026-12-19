from uuid import uuid4
from sqlalchemy import select, update, func
from sqlalchemy.dialects.postgresql import insert
from app.infrastructure.models import ReservaOnboardingModel

class ConflictoRol(Exception):
    pass

class RepositorioOnboarding:
    def __init__(self, sesiones):
        self.sesiones = sesiones

    def reservar(self, subject, rol):
        if not isinstance(subject, str) or not subject or len(subject) > 255 or '\n' in subject or '\r' in subject:
            raise ValueError('Identidad inválida')
        if rol not in ('ARRENDADOR', 'ARRENDATARIO'):
            raise ValueError('Rol inválido')
        with self.sesiones.begin() as sesion:
            stmt = insert(ReservaOnboardingModel).values(identidad_externa=subject, rol=rol, operacion_id=uuid4()).on_conflict_do_nothing(index_elements=['identidad_externa'])
            sesion.execute(stmt)
            reserva = sesion.execute(select(ReservaOnboardingModel).where(ReservaOnboardingModel.identidad_externa == subject)).scalar_one()
            if reserva.rol != rol:
                raise ConflictoRol('La selección inicial ya está reservada')
            return {'rol':reserva.rol, 'estado':reserva.estado, 'operacion_id':str(reserva.operacion_id)}

    def marcar(self, subject, rol, estado):
        if estado not in ('CONFIRMADO', 'ERROR_REINTENTABLE'): raise ValueError('Estado inválido')
        with self.sesiones.begin() as sesion:
            stmt = update(ReservaOnboardingModel).where(ReservaOnboardingModel.identidad_externa == subject, ReservaOnboardingModel.rol == rol)
            if estado == 'ERROR_REINTENTABLE': stmt = stmt.where(ReservaOnboardingModel.estado != 'CONFIRMADO')
            sesion.execute(stmt.values(estado=estado, actualizado_en=func.now()))
