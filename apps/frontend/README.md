# Frontend Rentify — Unidad 2

Aplicación Next.js 16 con React 19 y Tailwind CSS. Presenta los flujos reales de Usuarios, Propiedades, Arrendamientos y Finanzas; Notificaciones se muestra como capacidad asíncrona y no inventa una API de consulta que el servicio no ofrece.

## Frontera de seguridad

```text
Navegador -> Next.js BFF /api/gateway/* -> API Gateway -> microservicio
```

Auth0 mantiene la sesión cifrada en cookie HttpOnly. Solo el BFF obtiene el access token y lo envía al Gateway. El token no se guarda en `localStorage`, no se entrega mediante un endpoint al navegador y ninguna URL de microservicio se incluye en el bundle cliente. El Gateway sigue verificando firma JWKS, issuer, audience y expiración antes de producir el contexto interno firmado.

Variables requeridas:

```dotenv
APP_BASE_URL=http://localhost:3005
AUTH0_DOMAIN=https://tenant.example.auth0.com
AUTH0_CLIENT_ID=...
AUTH0_CLIENT_SECRET=...
AUTH0_SECRET=valor-aleatorio-largo
AUTH0_AUDIENCE=https://api.rentify.local
GATEWAY_INTERNAL_URL=http://api-gateway:3000
FRONTEND_GATEWAY_TIMEOUT_MS=6000
```

Los secretos son únicamente de servidor; no use el prefijo `NEXT_PUBLIC_`. El archivo `.env.example` contiene marcadores, no credenciales reales.

## Pantallas y recorrido

- Inicio: indicadores reales y acciones rápidas diferentes para arrendador y arrendatario.
- Perfil: consulta y edición de nombre, apellido y celular.
- Propiedades: listado y alta de propiedades y unidades persistentes.
- Arrendamientos: selección de propiedad y unidad, resolución exacta del arrendatario por correo verificado, confirmación de invitación, aceptación/rechazo/cancelación y ciclo contractual.
- Finanzas: garantía, cuotas, presentación y aprobación/rechazo de pagos.

La navegación se deriva de las capacidades firmadas que devuelve Usuarios. Un arrendatario no recibe la administración de Propiedades. Las operaciones muestran notificaciones flotantes accesibles solo después de que la API confirma el resultado.

La UI conserva los códigos `401`, `403` y `503`, muestra un error recuperable y permite reintentar. Las validaciones del cliente mejoran la interacción, pero las APIs mantienen la autoridad sobre reglas de negocio.

## Ejecución y pruebas

```powershell
npm run test:frontend

$env:AUTH0_DOMAIN='tenant.example.auth0.com'
$env:AUTH0_CLIENT_ID='synthetic-client'
$env:AUTH0_CLIENT_SECRET='synthetic-secret'
$env:AUTH0_SECRET='0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
$env:APP_BASE_URL='http://localhost:3005'
$env:AUTH0_AUDIENCE='https://api.rentify.local'
$env:GATEWAY_INTERNAL_URL='http://api-gateway:3000'
npm run build:frontend

docker compose config --quiet
docker compose build frontend
docker compose up -d --wait frontend
curl.exe -f http://localhost:3005/api/health
```

Para demostrar tolerancia a fallos sin borrar datos:

```powershell
docker compose stop arrendamientos
# Abra Arrendamientos: el Gateway/BFF responde 503 y la UI ofrece reintento.
# Perfil y Propiedades continúan operativos.
docker compose start arrendamientos
docker compose ps arrendamientos api-gateway frontend

docker compose stop finanzas
# Abra Finanzas: se observa el mismo error controlado.
docker compose start finanzas
docker compose ps finanzas api-gateway frontend
```

## Evidencias sugeridas

1. Login universal de Auth0.
2. Inicio con identidad activa.
3. Perfil y UUID del arrendatario.
4. Propiedad y unidad persistidas.
5. Invitación creada y aceptada desde dos sesiones.
6. Contrato activado después de condiciones y garantía.
7. Cuota, pago presentado y decisión del arrendador.
8. Pantalla de error 503 con un servicio detenido.
9. Recuperación del módulo tras reiniciarlo.
10. `docker compose ps` con frontend, Gateway, cinco servicios y bases saludables.

No se activa SMTP real durante este recorrido. El servicio Notificaciones conserva `NOTIFICATIONS_EMAIL_MODE=demo` y `NOTIFICATIONS_SMTP_REAL_ENABLED=false`.
