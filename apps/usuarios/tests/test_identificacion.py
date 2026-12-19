import pytest
from app.domain.identificacion import cedula_valida, identificacion_valida, es_ecuador

@pytest.mark.parametrize('valor', ['0100000009', '3000000004'])
def test_cedulas_sinteticas_validas(valor):
    assert cedula_valida(valor)

@pytest.mark.parametrize('valor', ['010000000', '0100000008', '0000000000', '2560000000', '0160000000', '010000000X'])
def test_cedulas_invalidas(valor):
    assert not cedula_valida(valor)

def test_documentos_extranjeros_y_alias():
    assert es_ecuador('República del Ecuador')
    assert identificacion_valida('PASAPORTE', 'EC', 'AB 123/45')
    assert identificacion_valida('CEDULA', 'Colombia', 'AB 123/45')
