# Publicador Outbox

Proceso independiente que reclama eventos persistidos por el monolito y los publica en `rentify.events`.

La reclamación usa una transacción PostgreSQL con `FOR UPDATE SKIP LOCKED`. Cada fila pasa a `RECLAMADO` con un identificador de publicador y puede recuperarse cuando vence su tiempo de reclamación. Solo se marca `PUBLICADO` después del publisher confirm de RabbitMQ.

La garantía es **at-least-once**: una caída después de publicar y antes de actualizar PostgreSQL puede producir una publicación duplicada. Los consumidores deben ser idempotentes; no se promete exactly-once.

El perfil Docker requiere `OUTBOX_DATABASE_URL`, apuntando a una base donde la migración Outbox haya sido aplicada explícitamente:

```sh
docker compose --profile outbox up -d --build outbox-publicador
```

La Entrega 3A no conecta este registro con invitaciones reales y no reemplaza SMTP.

## Modo sombra de invitaciones

La integración permanece desactivada salvo que se configure explícitamente:

```text
INVITATIONS_OUTBOX_SHADOW_ENABLED=true
INVITATIONS_JWE_KEY_ID=notifications-invitations-2026-01
INVITATIONS_JWE_KEY_BASE64URL=<32 bytes aleatorios en Base64URL sin padding>
```

La clave puede generarse localmente con `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. El valor es secreto y no debe guardarse en Git ni aparecer en logs. `INVITATIONS_JWE_KEY_ID` no es secreto: identifica la clave usada y debe cambiar al rotarla. Durante una rotación, Notificaciones deberá conservar temporalmente la clave anterior para eventos pendientes, aunque en esta entrega todavía no descifra el JWE.

Con la flag apagada —su valor por defecto— no se exige configuración JWE y el flujo continúa usando solo SMTP. Con la flag encendida, invitación y Outbox se confirman en la misma transacción, pero SMTP sigue siendo el único envío real; el evento se procesa en modo demostración.
