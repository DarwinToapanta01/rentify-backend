# Rentify Notificaciones

Microservicio independiente que consume `notifications.email-requested.q`, valida el contrato v1 y mantiene Inbox y estado de entrega en su propia base PostgreSQL.

## Modos de correo

- `demo` (predeterminado): valida y registra la Inbox; no descifra JWE, no construye mensajes y no abre conexiones SMTP.
- `smtp-prepared`: descifra el JWE, construye HTML y texto y persiste `PREPARADO`; nunca llama a SMTP.
- `smtp-enabled`: requiere además `NOTIFICATIONS_SMTP_REAL_ENABLED=true` y una configuración SMTP completa. No se activa en Compose ni en las pruebas.

El keyring se recibe como JSON en `NOTIFICATIONS_JWE_KEYRING_JSON`, por ejemplo `{"key-2026":"<clave Base64URL de 32 bytes>"}`. Se aceptan exclusivamente JWE compactos `dir` + `A256GCM`; el `kid` protegido debe coincidir con `keyId`. No se registran ni persisten el token, el JWE o la contraseña SMTP.

## Semántica de entrega

`EntregaCorreo` registra `PREPARADO`, `ENVIANDO`, `ENTREGADO`, `FALLIDO` o `AMBIGUO`. El intento se persiste antes de SMTP. Si SMTP pudo aceptar el mensaje pero el resultado no pudo persistirse, el intento queda `ENVIANDO`; tras el umbral configurado se vuelve `AMBIGUO` y no se reintenta automáticamente.

La garantía es **at-least-once**, no exactly-once. El `messageId` es determinista para ayudar a proveedores que deduplican, pero eso no convierte SMTP en una operación transaccional. Los eventos `email-delivered` y `email-failed` se registran junto al resultado real y solo se publican si el publicador independiente está activado explícitamente.

## Outbox de resultados

Una transición definitiva a `ENTREGADO` o `FALLIDO` y su `EventoOutboxNotificacion` se guardan en la misma transacción. La relación única por entrega impide resultados equivalentes duplicados. Los fallos reintentables y los estados `AMBIGUO` no producen eventos definitivos.

El publicador es un proceso separado (`src/publicador-resultados.js`) con confirmaciones RabbitMQ, mensajes persistentes, publicación `mandatory`, recuperación de reclamos y backoff acotado. Se activa independientemente mediante el perfil Compose `notifications-results` y `NOTIFICATIONS_RESULTS_PUBLISHER_ENABLED=true`; permanece apagado por defecto y no activa SMTP.

### Operación de estados ambiguos

- No reenviar automáticamente ni generar `email-failed`.
- Inspeccionar solo `eventId`, `deliveryId`, destinatario, intento, fechas y `providerMessageId` si existe; nunca token, JWE o credenciales.
- Si el proveedor permite consultar por `messageId`, reconciliar con evidencia y mediante una operación administrativa futura auditada.
- Si el proveedor no ofrece consulta, conservar `AMBIGUO` y resolver manualmente con el destinatario. No cambiar a `ENTREGADO` o `FALLIDO` por presunción.

Consulta operativa de solo lectura, sin datos secretos:

```sql
SELECT "requestedEventId", "deliveryId", "destinatario", "intentos",
       "intentoIniciadoEn", "actualizadoEn", "providerMessageId", "ultimoError"
FROM "EntregaCorreo"
WHERE "estado" = 'AMBIGUO'
ORDER BY "actualizadoEn";
```

## Desarrollo

```sh
npm test --workspace @rentify/notificaciones
docker compose config --quiet
```

La API expone `GET http://localhost:3001/health`. Antes de desplegar una migración sobre una base existente, valídela en una base desechable aislada.
