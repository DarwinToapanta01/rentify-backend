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

`@rentify/service-auth` firma con HMAC el método, ruta, UUID, capacidades y timestamp. No sustituye Auth0: el Gateway debe validar el access token antes de firmar. Los servicios no deben exponerse a Internet y cada caso de uso filtra por propietario o participante.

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

## Siguiente bloque exacto

Implementar API Gateway y Usuarios. Usuarios es candidato a Python + FastAPI conservando UUID, `sub`, correo verificado y capacidades. El Gateway validará Auth0, firmará el contexto interno y enrutará Propiedades; entonces se retirará la exposición directa temporal del puerto 3002.
