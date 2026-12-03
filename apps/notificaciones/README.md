# Rentify Notificaciones

Primer microservicio independiente de Rentify. Consume `notifications.email-requested.q`, valida el contrato compartido v1 y registra únicamente metadatos técnicos.

En esta entrega opera en modo demostración: no descifra el JWE, no usa SMTP, no modifica invitaciones y no publica eventos `email-delivered` ni `email-failed`.

## Ejecución

Desde la raíz:

```sh
npm test --workspace @rentify/notificaciones
docker compose up -d --build --wait rabbitmq notificaciones
```

La API expone solamente `GET http://localhost:3001/health`. La deduplicación actual es local y volátil; reduce duplicados durante un único proceso, pero debe reemplazarse por una Inbox persistente en una entrega posterior.
