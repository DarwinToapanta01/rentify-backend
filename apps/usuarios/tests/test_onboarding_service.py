import pytest
from app.application.onboarding import Onboarding
from app.infrastructure.onboarding_repository import ConflictoRol
from app.infrastructure.auth0_management import ManagementNoDisponible

class Repo:
    def __init__(self): self.data = {}
    def reservar(self, sub, rol):
        if sub in self.data and self.data[sub]['rol'] != rol: raise ConflictoRol()
        return self.data.setdefault(sub, {'rol':rol, 'estado':'PENDIENTE', 'operacion_id':'op-test'})
    def marcar(self, sub, rol, estado): self.data[sub]['estado'] = estado

class Auth:
    def __init__(self): self.roles = set(); self.calls = 0; self.fail = False
    def roles_actuales(self, sub): return self.roles.copy()
    def asignar(self, sub, rol):
        self.calls += 1
        if self.fail: raise ManagementNoDisponible()
        self.roles.add(rol)

@pytest.mark.parametrize('rol', ['ARRENDADOR', 'ARRENDATARIO'])
def test_seleccion_y_reintento(rol):
    repo, auth = Repo(), Auth()
    service = Onboarding(repo, auth)
    auth.fail = True
    with pytest.raises(ManagementNoDisponible): service.registrar('auth0|test', rol)
    assert repo.data['auth0|test']['estado'] == 'ERROR_REINTENTABLE'
    auth.fail = False
    assert service.registrar('auth0|test', rol)['estado'] == 'CONFIRMADO'
    assert service.registrar('auth0|test', rol)['estado'] == 'CONFIRMADO'
    assert auth.calls == 2
    with pytest.raises(ConflictoRol): service.registrar('auth0|test', 'ARRENDATARIO' if rol == 'ARRENDADOR' else 'ARRENDADOR')

def test_reconciliar_asignacion_previa_y_rechazar_admin():
    repo, auth = Repo(), Auth()
    repo.reservar('auth0|test', 'ARRENDADOR')
    auth.roles.add('ARRENDADOR')
    assert Onboarding(repo, auth).registrar('auth0|test', 'ARRENDADOR')['estado'] == 'CONFIRMADO'
    assert auth.calls == 0
    with pytest.raises(ValueError): Onboarding(repo, auth).registrar('auth0|test', 'ADMIN')
