"""Cliente servidor para consultar y asignar roles de negocio en Auth0."""
import json
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


class ManagementNoDisponible(Exception):
    pass


class Auth0Management:
    def __init__(self, domain, client_id, client_secret, arrendador_id, arrendatario_id, opener=urlopen):
        self.domain = (domain or '').strip().removeprefix('https://').rstrip('/')
        self.client_id = client_id
        self.client_secret = client_secret
        self.roles = {'ARRENDADOR': arrendador_id, 'ARRENDATARIO': arrendatario_id}
        self.opener = opener

    def _configurar(self):
        parsed = urlsplit('https://' + self.domain)
        if (not self.domain or parsed.hostname != self.domain or parsed.port or parsed.path or
            not self.client_id or not self.client_secret or not all(self.roles.values()) or
            len(set(self.roles.values())) != 2):
            raise ManagementNoDisponible('Management API no configurada')

    def _request(self, path, data=None, token=None):
        headers = {'Accept':'application/json'}
        if data is not None: headers['Content-Type'] = 'application/json'
        if token is not None: headers['Authorization'] = 'Bearer ' + token
        request = Request('https://' + self.domain + path,
                          data=json.dumps(data).encode() if data is not None else None,
                          headers=headers, method='POST' if data is not None else 'GET')
        try:
            with self.opener(request, timeout=5) as response:
                content = response.read(1024 * 1024 + 1)
                if len(content) > 1024 * 1024: raise ValueError()
                return json.loads(content) if content else None
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError):
            raise ManagementNoDisponible('No se pudo completar la operación de Auth0') from None

    def _token(self):
        self._configurar()
        result = self._request('/oauth/token', {'grant_type':'client_credentials', 'client_id':self.client_id,
                               'client_secret':self.client_secret, 'audience':'https://' + self.domain + '/api/v2/'})
        if not isinstance(result, dict) or not isinstance(result.get('access_token'), str):
            raise ManagementNoDisponible('Respuesta de Auth0 inválida')
        return result['access_token']

    def roles_actuales(self, subject):
        token = self._token()
        actual = set()
        for page in range(100):
            path = '/api/v2/users/' + quote(subject, safe='') + f'/roles?per_page=100&page={page}'
            roles = self._request(path, token=token)
            if not isinstance(roles, list): raise ManagementNoDisponible('Respuesta de Auth0 inválida')
            actual.update(item.get('id') for item in roles if isinstance(item, dict))
            if len(roles) < 100:
                return {name for name, role_id in self.roles.items() if role_id in actual}
        raise ManagementNoDisponible('Límite de roles excedido')

    def asignar(self, subject, rol):
        if rol not in self.roles: raise ValueError('Rol inválido')
        token = self._token()
        self._request('/api/v2/users/' + quote(subject, safe='') + '/roles', {'roles':[self.roles[rol]]}, token)
