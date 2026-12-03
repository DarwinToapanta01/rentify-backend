# Publicador Outbox

Proceso independiente que reclama eventos persistidos por el monolito y los publica en `rentify.events`.

La reclamación usa una transacción PostgreSQL con `FOR UPDATE SKIP LOCKED`. Cada fila pasa a `RECLAMADO` con un identificador de publicador y puede recuperarse cuando vence su tiempo de reclamación. Solo se marca `PUBLICADO` después del publisher confirm de RabbitMQ.

La garantía es **at-least-once**: una caída después de publicar y antes de actualizar PostgreSQL puede producir una publicación duplicada. Los consumidores deben ser idempotentes; no se promete exactly-once.

El perfil Docker requiere `OUTBOX_DATABASE_URL`, apuntando a una base donde la migración Outbox haya sido aplicada explícitamente:

```sh
docker compose --profile outbox up -d --build outbox-publicador
```

La Entrega 3A no conecta este registro con invitaciones reales y no reemplaza SMTP.
