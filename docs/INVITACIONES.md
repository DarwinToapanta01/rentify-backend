# Invitaciones de arrendamiento

## Flujo

1. Un `ARRENDADOR` crea una invitación para una unidad propia.
2. Rentify verifica que la unidad esté habilitada, no tenga un contrato incompatible ni otra invitación pendiente.
3. Se genera un token criptográficamente aleatorio de 256 bits. PostgreSQL recibe únicamente su hash SHA-256.
4. El correo contiene un enlace con el token y vencimiento de 24 horas.
5. El destinatario inicia sesión con Auth0. Su claim `email` debe coincidir y `email_verified` debe ser `true`.
6. El `ARRENDATARIO` acepta o rechaza. El token no puede reutilizarse.

La aceptación no crea, modifica ni activa contratos.

## Endpoints

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| `POST` | `/api/v1/invitaciones` | ARRENDADOR | Crear y enviar invitación |
| `GET` | `/api/v1/invitaciones` | ARRENDADOR | Listar invitaciones propias |
| `GET` | `/api/v1/invitaciones/mias` | ARRENDATARIO | Listar invitaciones destinadas al usuario |
| `POST` | `/api/v1/invitaciones/aceptar` | ARRENDATARIO | Aceptar usando `{ "token": "..." }` |
| `POST` | `/api/v1/invitaciones/rechazar` | ARRENDATARIO | Rechazar usando `{ "token": "..." }` |
| `POST` | `/api/v1/invitaciones/:id/cancelar` | ARRENDADOR | Cancelar una invitación pendiente propia |
| `POST` | `/api/v1/invitaciones/:id/reenviar` | ARRENDADOR | Renovar token y vencimiento y volver a enviar |

## Correo SMTP

Configure:

```dotenv
CORREO_MODO=smtp
FRONTEND_URL=https://app.rentify.example
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=usuario
SMTP_PASSWORD=secreto
SMTP_FROM="Rentify <no-reply@example.com>"
```

En desarrollo puede usar `CORREO_MODO=desarrollo`. El enlace completo aparece en la consola local para facilitar pruebas. Este adaptador se bloquea en producción y nunca debe utilizarse para datos reales.

Cada intento queda registrado con estado `PENDIENTE`, `ENVIADO` o `FALLIDO`, contador, fecha y último error. Un fallo SMTP conserva la invitación pendiente y permite reintentar mediante el endpoint de reenvío.

## Seguridad y concurrencia

- El token completo nunca se persiste ni se devuelve en respuestas API.
- La API no confía en correos, roles ni identificadores de usuario enviados por el cliente.
- El correo se obtiene de los claims verificados de Auth0.
- La reserva utiliza una transacción serializable, bloqueo asesor por unidad y una clave única de reserva.
- Las transiciones terminales liberan la reserva y se escriben condicionalmente desde `PENDIENTE`.
