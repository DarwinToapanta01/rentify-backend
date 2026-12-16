# API Gateway

Único punto de entrada público de las APIs extraídas. Verifica JWT Auth0 RS256 mediante JWKS remoto (`issuer`, `audience`, expiración y firma), elimina cualquier contexto de identidad enviado por el cliente y genera uno HMAC nuevo para Usuarios o Propiedades. El mapa de rutas es explícito y nunca hace fallback al monolito.

## Autorización Auth0

El access token debe estar destinado al identificador configurado en `AUTH0_AUDIENCE` y contener al menos una capacidad reconocida. Con `AUTH0_CLAIMS_NAMESPACE=https://rentify.app`, el Gateway acepta exclusivamente `ARRENDADOR` y `ARRENDATARIO` desde uno de estos arreglos:

- `https://rentify.app/roles` (ruta recomendada);
- `https://rentify.app/capabilities`;
- `permissions` de Auth0 RBAC.

La Post-Login Action en `auth0/actions/agregarClaimsRentify.js` toma los roles realmente asignados por Auth0, descarta cualquier otro valor y añade `https://rentify.app/roles` solamente al access token. No concede roles, no depende de un Client ID y no confía en datos enviados por el navegador.

Configuración mínima en Auth0 Dashboard:

1. En **Applications > APIs**, cree o seleccione la API cuyo Identifier sea exactamente `https://api.rentify.local`, algoritmo RS256, y active RBAC.
2. En **User Management > Roles**, cree `ARRENDADOR` y `ARRENDATARIO` y asigne a cada usuario solo los roles que correspondan.
3. En **Actions > Library**, despliegue la Action del repositorio como **Login / Post Login**.
4. En **Actions > Flows > Login**, añada la Action al flujo y pulse **Apply**.
5. Cierre la sesión existente y vuelva a iniciar sesión para emitir un access token nuevo.

La opción **Add Permissions in the Access Token** no es necesaria para el claim de roles de la Action. Si se usa el fallback `permissions`, los nombres de permisos también deben ser exactamente `ARRENDADOR` o `ARRENDATARIO` y esa opción sí debe estar activada.

Rutas: `/api/v1/usuarios/*` → Usuarios, `/api/v1/propiedades/*` y `/api/v1/unidades/*` → Propiedades. Una caída o timeout se traduce en `503 SERVICIO_NO_DISPONIBLE`.
