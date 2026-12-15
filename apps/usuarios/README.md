# Usuarios

Microservicio FastAPI con PostgreSQL y Alembic propios. No guarda contraseñas ni consulta tablas del monolito.

El Gateway deriva el UUID interno como UUIDv5(`IDENTITY_UUID_NAMESPACE`, `Auth0 sub`) y firma método, ruta (incluido query string), UUID, capacidades ordenadas, timestamp, `sub` y nonce con HMAC-SHA256. Usuarios recalcula el UUID, compara la firma en tiempo constante, admite 60 segundos de desviación y rechaza nonces repetidos durante esa ventana. En despliegues con varias réplicas, el registro de nonces debe trasladarse a un almacén compartido (por ejemplo Redis).

Endpoints: `GET /health`, `GET /api/v1/usuarios/me` y `PATCH /api/v1/usuarios/me`.
