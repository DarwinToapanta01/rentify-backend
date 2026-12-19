from app.infrastructure.onboarding_repository import ConflictoRol
from app.infrastructure.auth0_management import ManagementNoDisponible

class Onboarding:
    def __init__(self, repo, auth0): self.repo, self.auth0 = repo, auth0

    def registrar(self, subject, rol):
        if rol not in ('ARRENDADOR', 'ARRENDATARIO'): raise ValueError('Rol inválido')
        actuales = self.auth0.roles_actuales(subject)
        if actuales - {rol}: raise ConflictoRol('La cuenta ya tiene otro rol de negocio')
        reserva = self.repo.reservar(subject, rol)
        try:
            if rol not in actuales:
                self.auth0.asignar(subject, rol)
            confirmados = self.auth0.roles_actuales(subject)
            if confirmados != {rol}: raise ManagementNoDisponible('No se pudo confirmar la asignación')
            self.repo.marcar(subject, rol, 'CONFIRMADO')
            return {'rol':rol, 'estado':'CONFIRMADO', 'operacion_id':reserva['operacion_id']}
        except ManagementNoDisponible:
            self.repo.marcar(subject, rol, 'ERROR_REINTENTABLE')
            raise
