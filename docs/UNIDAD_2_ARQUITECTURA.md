# Unidad 2: auditoría y migración incremental

## Estado real

Rentify conserva el monolito v0.8.0 como sistema funcional. Existen dos microservicios de negocio independientes: Notificaciones y Propiedades. El objetivo académico de cinco servicios y API Gateway todavía no está completo.

## Auditoría orientada a implementación

| Dominio | Código reutilizable | Acoplamiento o transacción crítica | Orden recomendado |
|---|---|---|---|
| Propiedades | Entidades, código de unidad, CRUD y autorización por dueño | Disponibilidad consulta Contrato y Ocupación | Extraído primero; disponibilidad permanece en monolito |
| Usuarios | Perfil, capacidades y vínculo Auth0 | Registro idempotente por `sub`, correo verificado y UUID referenciado por todos | Segundo; candidato a FastAPI sin cambiar IDs |
| Arrendamientos | Invitaciones, contratos, renovaciones y ocupación | Invitación + Outbox; activación + garantía; exclusión de períodos | Tercero, tras definir APIs de Usuarios y Propiedades |
| Finanzas | Cuotas, pagos, garantía, cargos y liquidación | RN-01 a RN-05; transacciones y bloqueos | Cuarto; mantener juntas RN-01 a RN-05 |
| Notificaciones | Inbox, JWE, SMTP preparado y Outbox de resultados | At-least-once y resultados ambiguos | Ya independiente; SMTP real apagado |

Las escrituras no compartirán bases. Las referencias externas serán UUID sin claves foráneas cruzadas. Operaciones antes transaccionales entre dominios usarán Outbox, eventos idempotentes y estados pendientes; no se simulará atomicidad distribuida.

## Bases autónomas previstas

- `rentify_users`: identidad local, perfil y capacidades.
- `rentify_properties`: propiedades y unidades.
- `rentify_leases`: invitaciones, contratos, renovaciones y ocupación.
- `rentify_finance`: cuotas, pagos, garantías, cargos y liquidaciones.
- `rentify_notifications`: Inbox, entregas y Outbox de resultados.

## Contrato HTTP inicial para Next.js

El frontend conservará `/api/v1`. El futuro Gateway verificará Auth0 y enrutará Usuarios, Propiedades/Unidades, Invitaciones/Contratos/Renovaciones y Finanzas a sus respectivos servicios. Propiedades implementa CRUD de propiedades y unidades. `/unidades/:id/disponibilidad` sigue en el monolito hasta disponer de una proyección de Arrendamientos; no se ofrece una respuesta parcial o ficticia.

## Seguridad interna

`@rentify/service-auth` firma con HMAC el método, ruta, UUID, capacidades, timestamp, sujeto externo y nonce. No sustituye Auth0: el Gateway valida primero el access token. Los servicios no se exponen a Internet y cada caso de uso filtra por propietario o participante.

## Frontend mínimo para la demostración

Login Auth0, selección de capacidad, perfil, propiedades/unidades, invitaciones, ciclo contractual, cuotas, pagos y garantía. Todos los requests deberán usar exclusivamente el Gateway.

## Evidencias académicas pendientes

1. `docker compose ps` con Gateway, cinco servicios, cinco bases y RabbitMQ saludables.
2. Diagrama de contenedores y propiedad de datos.
3. Login Auth0 y frontend llamando exclusivamente al Gateway.
4. CRUD de Propiedades y aislamiento entre propietarios.
5. Flujo invitación/contrato y evento RabbitMQ.
6. Cuotas y pagos demostrando RN-01 a RN-05.
7. Inbox/Outbox y deduplicación de Notificaciones.
8. Suites y reconstrucción desde un clon limpio.

## Bloque 2 implementado: Gateway y Usuarios

- `apps/api-gateway` es el único puerto público de Usuarios y Propiedades. Valida JWT RS256 con JOSE/JWKS, issuer, audience y expiración; su mapa explícito nunca reenvía al monolito.
- `apps/usuarios` usa Python 3.13, FastAPI, SQLAlchemy, Alembic y PostgreSQL autónomo. No almacena contraseñas ni consulta tablas del monolito.
- El UUID local es UUIDv5(namespace, `sub`). El contexto interno firma método, ruta con query string, UUID, capacidades ordenadas, timestamp, `sub` y nonce. La ventana es de 60 segundos y cada nonce solo puede consumirse una vez por instancia.
- Propiedades dejó de publicar el puerto 3002. Las bases de Usuarios y Propiedades solo están en la red interna de Compose.

| Evidencia | Resultado esperado |
|---|---|
| `GET /api/v1/usuarios/me` con access token válido | Perfil persistido en `rentify_users` |
| `GET /api/v1/propiedades` con capacidad ARRENDADOR | Inventario persistido en `rentify_properties` |
| Detener `propiedades` | Gateway y Usuarios continúan sanos; ruta de Propiedades devuelve 503 |
| Reiniciar `propiedades` | Healthcheck vuelve a 200 y no se pierde inventario |
| Ruta no mapeada | 404; nunca hay fallback al monolito |

Demostración segura (PowerShell, con un access token de prueba del tenant configurado):

```powershell
docker compose up -d --wait usuarios-db usuarios propiedades-db propiedades api-gateway
$token = '<ACCESS_TOKEN_DE_PRUEBA>'
Invoke-RestMethod http://127.0.0.1:3000/api/v1/usuarios/me -Headers @{ Authorization = "Bearer $token" }
Invoke-RestMethod http://127.0.0.1:3000/api/v1/propiedades -Headers @{ Authorization = "Bearer $token" }
docker compose stop propiedades
Invoke-WebRequest http://127.0.0.1:3000/api/v1/propiedades -Headers @{ Authorization = "Bearer $token" } -SkipHttpErrorCheck
Invoke-RestMethod http://127.0.0.1:3000/api/v1/usuarios/me -Headers @{ Authorization = "Bearer $token" }
docker compose start propiedades
docker compose exec -T api-gateway node -e "fetch('http://propiedades:3002/health').then(async r=>console.log(r.status,await r.text()))"
```

El token debe contener `ARRENDADOR` o `ARRENDATARIO` en `https://rentify.app/capabilities`, `https://rentify.app/roles` o `permissions`. No se incluye un bypass JWT de desarrollo.

## Bloque 3 implementado: Arrendamientos y Finanzas

- `apps/arrendamientos`: invitaciones por UUID, contratos, aceptación, activación, finalización, renovaciones y entrega. PostgreSQL aplica RN-04 con exclusión GiST por unidad/período.
- `apps/finanzas`: cuotas, pagos, mora, descuento, garantías, cargos y liquidación. RN-03 también está protegida por trigger PostgreSQL y RN-05 se ejecuta en una transacción idempotente.
- Finanzas sincroniza una proyección local consultando la API firmada de Arrendamientos. Arrendamientos valida unidades mediante Propiedades y garantías mediante Finanzas. Ningún servicio lee tablas de otro.
- Gateway enruta contratos/invitaciones/renovaciones a Arrendamientos y las subrutas financieras, cuotas, pagos, cargos y garantías a Finanzas. No existe fallback al monolito.
- Compose contiene cinco bases autónomas: Usuarios, Propiedades, Arrendamientos, Finanzas y Notificaciones.

Limitaciones explícitas: la invitación por token/correo del monolito no fue migrada; el nuevo flujo usa el UUID de un arrendatario existente y no envía correo. Los paneles agregados y la disponibilidad desde Propiedades requieren proyecciones/eventos posteriores. El frontend debe cambiar la aceptación de invitación al endpoint identificado por UUID.

### Endpoints de Arrendamientos

| Método y ruta | Responsabilidad |
|---|---|
| `POST /api/v1/invitaciones` | Invitar un `inquilinoId` a una unidad propia |
| `GET /api/v1/invitaciones` y `/invitaciones/mias` | Consultar invitaciones propias |
| `POST /api/v1/invitaciones/:id/aceptar`, `/rechazar`, `/cancelar` | Decidir invitación |
| `POST /api/v1/contratos` | Crear contrato desde invitación aceptada |
| `GET /api/v1/contratos` y `/contratos/:id` | Consultar contratos por participación |
| `POST /api/v1/contratos/:id/aceptar-condiciones`, `/activar`, `/finalizar` | Ciclo contractual |
| `GET/POST /api/v1/contratos/:id/renovaciones` | Consultar o proponer renovación |
| `POST /api/v1/renovaciones/:id/aceptar` o `/rechazar` | Decidir renovación |
| `GET /api/v1/contratos/:id/ocupacion` | Consultar ocupación |
| `POST /api/v1/contratos/:id/entrega/solicitar` o `/confirmar` | Entrega de unidad |

### Endpoints de Finanzas

| Método y ruta | Responsabilidad |
|---|---|
| `GET/POST /api/v1/contratos/:id/cuotas` | Consultar o generar cuota |
| `PATCH /api/v1/cuotas/:id` | Modificar una cuota no pagada |
| `GET /api/v1/cuotas/:id/mora` | Calcular mora simple |
| `POST /api/v1/cuotas/:id/pagos` | Presentar pago |
| `GET /api/v1/contratos/:id/pagos` | Consultar pagos |
| `POST /api/v1/pagos/:id/aprobar` o `/rechazar` | Revisar pago |
| `GET/POST /api/v1/contratos/:id/garantia` | Consultar o registrar garantía |
| `POST /api/v1/contratos/:id/garantia/confirmar` | Confirmar garantía suficiente |
| `GET/POST /api/v1/contratos/:id/cargos` | Consultar o registrar cargos |
| `POST /api/v1/cargos/:id/aprobar` | Aprobar cargo |
| `POST /api/v1/contratos/:id/liquidacion-garantia` | Liquidación idempotente |

### Comandos de demostración

```powershell
docker compose up -d --wait
docker compose ps
npm run test:arrendamientos
npm run test:finanzas
npm run test:gateway

# Requiere un access token de prueba del tenant configurado.
$token = '<ACCESS_TOKEN_DE_PRUEBA>'
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod http://127.0.0.1:3000/api/v1/contratos -Headers $headers

# Demostración de aislamiento, sin eliminar contenedores ni volúmenes.
docker compose stop arrendamientos
docker compose start arrendamientos
docker compose stop finanzas
docker compose start finanzas
```

Tecnologías: Usuarios usa Python/FastAPI/SQLAlchemy/Alembic; los demás servicios usan Node.js/Express; Propiedades, Arrendamientos, Finanzas y Notificaciones tienen PostgreSQL autónomo mediante sus adaptadores/migraciones; Notificaciones además usa RabbitMQ con Inbox/Outbox.

## Siguiente bloque

Construir el frontend Next.js y completar las proyecciones de disponibilidad/paneles necesarias para eliminar las últimas lecturas funcionales del monolito.
