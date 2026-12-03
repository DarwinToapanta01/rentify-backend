# Rentify Notificaciones

Primer microservicio independiente de Rentify. Consume `notifications.email-requested.q`, valida el contrato compartido v1 y registra únicamente metadatos técnicos.

En esta entrega opera en modo demostración: no descifra el JWE, no usa SMTP, no modifica invitaciones y no publica eventos `email-delivered` ni `email-failed`.

## Ejecución

Desde la raíz:

```sh
npm test --workspace @rentify/notificaciones
docker compose up -d --build --wait rabbitmq notificaciones
```

La API expone solamente `GET http://localhost:3001/health`.

## Inbox persistente

El servicio mantiene su propia base PostgreSQL y registra cada `eventId` antes del procesamiento. Una reclamación identifica al consumidor que trabaja sobre el evento y tiene vencimiento, de modo que otro proceso puede recuperar trabajo abandonado. Los eventos `PROCESADO` se reconocen después de reinicios y no vuelven a ejecutar el caso de uso.

La garantía continúa siendo **at-least-once**: la Inbox evita repetir el procesamiento coordinado, pero no puede ofrecer exactly-once para futuros efectos externos. Antes de incorporar SMTP será necesario coordinar el efecto y su resultado con un diseño idempotente.

La imagen ejecuta las migraciones ubicadas en `prisma/migrations` antes de iniciar Node.js. Su base es independiente y no contiene tablas del monolito.
