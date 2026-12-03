# Rentify Notificaciones

Microservicio independiente que consume `notifications.email-requested.q`, valida el contrato v1 y mantiene Inbox y estado de entrega en su propia base PostgreSQL.

## Modos de correo

- `demo` (predeterminado): valida y registra la Inbox; no descifra JWE, no construye mensajes y no abre conexiones SMTP.
- `smtp-prepared`: descifra el JWE, construye HTML y texto y persiste `PREPARADO`; nunca llama a SMTP.
- `smtp-enabled`: requiere además `NOTIFICATIONS_SMTP_REAL_ENABLED=true` y una configuración SMTP completa. No se activa en Compose ni en las pruebas.

El keyring se recibe como JSON en `NOTIFICATIONS_JWE_KEYRING_JSON`, por ejemplo `{"key-2026":"<clave Base64URL de 32 bytes>"}`. Se aceptan exclusivamente JWE compactos `dir` + `A256GCM`; el `kid` protegido debe coincidir con `keyId`. No se registran ni persisten el token, el JWE o la contraseña SMTP.

## Semántica de entrega

`EntregaCorreo` registra `PREPARADO`, `ENVIANDO`, `ENTREGADO`, `FALLIDO` o `AMBIGUO`. El intento se persiste antes de SMTP. Si SMTP pudo aceptar el mensaje pero el resultado no pudo persistirse, el intento queda `ENVIANDO`; tras el umbral configurado se vuelve `AMBIGUO` y no se reintenta automáticamente.

La garantía es **at-least-once**, no exactly-once. El `messageId` es determinista para ayudar a proveedores que deduplican, pero eso no convierte SMTP en una operación transaccional. Los eventos `email-delivered` y `email-failed` se construyen y validan solo después de persistir el resultado real; esta entrega no los publica.

## Desarrollo

```sh
npm test --workspace @rentify/notificaciones
docker compose config --quiet
```

La API expone `GET http://localhost:3001/health`. Antes de desplegar una migración sobre una base existente, valídela en una base desechable aislada.
