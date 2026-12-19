import re
import unicodedata

def es_ecuador(pais):
    normalizado = ''.join(c for c in unicodedata.normalize('NFKD', (pais or '').strip().casefold()) if not unicodedata.combining(c))
    return normalizado in {'ec', 'ecuador', 'ecu', 'republica del ecuador'}

def cedula_valida(numero):
    if not isinstance(numero, str) or not re.fullmatch(r'[0-9]{10}', numero): return False
    provincia = int(numero[:2])
    if provincia not in {*range(1, 25), 30} or int(numero[2]) > 5: return False
    suma = 0
    for indice, digito in enumerate(numero[:9]):
        valor = int(digito) * (2 if indice % 2 == 0 else 1)
        suma += valor - 9 if valor > 9 else valor
    return (10 - suma % 10) % 10 == int(numero[9])

def identificacion_valida(tipo, pais, numero):
    if not numero: return False
    if tipo == 'CEDULA' and es_ecuador(pais): return cedula_valida(numero)
    return bool(re.fullmatch(r'[^\x00-\x1f\x7f]{1,64}', numero))
