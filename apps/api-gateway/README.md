# API Gateway

Único punto de entrada público de las APIs extraídas. Verifica JWT Auth0 RS256 mediante JWKS remoto (`issuer`, `audience`, expiración y firma), elimina cualquier contexto de identidad enviado por el cliente y genera uno HMAC nuevo para Usuarios o Propiedades. El mapa de rutas es explícito y nunca hace fallback al monolito.

Rutas: `/api/v1/usuarios/*` → Usuarios, `/api/v1/propiedades/*` y `/api/v1/unidades/*` → Propiedades. Una caída o timeout se traduce en `503 SERVICIO_NO_DISPONIBLE`.
