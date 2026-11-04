# Autenticación y autorización

Desde Rentify v0.3.0 se usa OAuth 2.0/OpenID Connect con Auth0. La API v0.4.0 valida localmente cada access token JWT contra las claves públicas JWKS del tenant. Solo acepta `RS256` y comprueba firma, emisor, audiencia y expiración.

## Configuración de Auth0

1. Cree una **API** en Auth0 y asigne un identificador; ese valor será `AUTH0_AUDIENCE`.
2. Use como `AUTH0_ISSUER_BASE_URL` la URL HTTPS del tenant, con barra final, por ejemplo `https://tenant.us.auth0.com/`.
3. Configure la aplicación cliente autorizada para solicitar access tokens destinados a esa API.
   Para gestionar invitaciones como arrendatario, el access token debe incluir los claims confiables `email` y `email_verified` (por ejemplo, mediante una Auth0 Action o scopes configurados en el tenant).
4. Defina en Rentify:

   ```dotenv
   NODE_ENV=production
   AUTH_MODO=auth0
   AUTH0_ISSUER_BASE_URL=https://tenant.us.auth0.com/
   AUTH0_AUDIENCE=https://api.rentify.example
   ```

5. Vincule el claim `sub` de Auth0 con `Usuario.identidadExterna`. En un entorno local puede hacerlo con:

   ```powershell
   npm run usuario:vincular -- --correo=arrendador@example.com "--identidad=auth0|identificador"
   ```

Los roles se administran exclusivamente en PostgreSQL. Rentify solo reconoce `ARRENDADOR` y `ARRENDATARIO`, uno por usuario; nunca toma roles ni identificadores de propietario enviados en el cuerpo, query string o headers del cliente.

## Uso de la API

Envíe `Authorization: Bearer <access_token>` y consulte `GET /api/v1/usuarios/me` para obtener el usuario local. Un token ausente o inválido produce 401; una identidad válida sin usuario vinculado o un rol insuficiente produce 403.

## Desarrollo local

`AUTH_MODO=desarrollo` habilita el header `x-usuario-demo`, cuyo valor debe ser el UUID de un usuario existente. El usuario y su rol siempre se consultan en PostgreSQL. Este modo devuelve error y no autentica cuando `NODE_ENV=production`.

No guarde tokens ni secretos en el repositorio. El backend no necesita el client secret de Auth0 para validar access tokens firmados asimétricamente.
