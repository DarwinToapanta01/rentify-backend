# Rentify Backend v0.8.0

## Migración a microservicios - Unidad 2

El monolito continúa operativo mientras se extraen capacidades mediante un patrón strangler. Actualmente funcionan dos microservicios de negocio independientes:

- `apps/notificaciones`: Inbox, correo preparado y Outbox de resultados; SMTP real apagado.
- `apps/propiedades`: inventario de propiedades y unidades con PostgreSQL propio y autorización por propietario.

El objetivo de cinco microservicios, API Gateway, diversidad con FastAPI y frontend Next.js integrado sigue en construcción. La auditoría y el siguiente bloque están en [docs/UNIDAD_2_ARQUITECTURA.md](docs/UNIDAD_2_ARQUITECTURA.md).

Backend académico para propiedades, invitaciones, ciclo contractual, garantías, cuotas, pagos y liquidaciones, construido con Node.js, Express, PostgreSQL, Prisma, DDD y arquitectura de cebolla.

## Workspace e infraestructura local

El repositorio adopta un workspace npm incremental para paquetes compartidos, sin mover el monolito de la raíz. `packages/event-contracts` contiene los contratos v1 de eventos; el monolito no los publica todavía.

RabbitMQ local se levanta con `npm run infra:rabbitmq:up` y se detiene sin borrar su volumen con `npm run infra:rabbitmq:stop`. La consola de desarrollo queda en `http://127.0.0.1:15672`. Consulte `infrastructure/rabbitmq/README.md` para variables y topología.

## Instalación

1. Instale dependencias con `npm install`.
2. Copie `.env.example` a `.env` únicamente si todavía no existe y configure PostgreSQL, Auth0 y correo.
3. Genere Prisma Client con `npm run db:generate`.
4. Aplique migraciones con `npx prisma migrate deploy`.
5. Inicie la API con `npm run dev`.

No almacene tokens, contraseñas SMTP ni secretos de Auth0 en el repositorio.

## Autenticación y capacidades

Rentify valida access tokens Auth0 mediante JWKS (RS256, emisor, audiencia y expiración). `POST /api/v1/usuarios/registro` crea de forma idempotente el usuario local a partir de un `sub` y correo verificado confiables. Los usuarios nuevos pueden actuar como `ARRENDADOR` y `ARRENDATARIO` con un solo UUID; el campo `rol` se conserva temporalmente para compatibilidad, pero la autorización usa `capacidades` y la relación concreta con cada recurso.

`GET /api/v1/usuarios/me` devuelve `roles` y el campo legado `rol`. `PATCH /api/v1/usuarios/me` permite modificar únicamente nombre, apellido y celular. No existe un `/login` local y PostgreSQL no almacena contraseñas.

En desarrollo local puede usarse `x-usuario-demo` para endpoints de usuarios ya existentes. Este modo se rechaza cuando `NODE_ENV=production`; el registro siempre exige un access token Auth0 válido.

Consulte [docs/AUTENTICACION.md](docs/AUTENTICACION.md), [docs/INVITACIONES.md](docs/INVITACIONES.md) y [docs/REGLAS_NEGOCIO.md](docs/REGLAS_NEGOCIO.md).

## Consultas para paneles

La API ofrece listados de contratos por relación (`TODOS`, `ARRENDADOR` o `ARRENDATARIO`), detalle contractual protegido, cuotas filtradas, historial de pagos, garantía, cargos y resúmenes ligeros para ambos paneles. Todos los filtros se combinan con el UUID autenticado; el cliente nunca selecciona el usuario cuyos datos desea consultar.

Los listados nuevos responden con `items` y metadatos `paginacion`. El límite máximo es 100. `GET /contratos/:id/cuotas` conserva la respuesta histórica sin paginar cuando no se envían filtros, para no romper consumidores anteriores.

El inventario base está en [docs/API_V070.md](docs/API_V070.md) y el ciclo contractual en [docs/CICLO_CONTRACTUAL_V080.md](docs/CICLO_CONTRACTUAL_V080.md). La especificación OpenAPI 3.1 está en [docs/openapi.yaml](docs/openapi.yaml).

## Ciclo contractual v0.8.0

La vigencia por fechas, el estado administrativo y la ocupación física son conceptos independientes. El vencimiento no finaliza el contrato ni libera la unidad. Un arrendatario solicita la entrega, el arrendador confirma la recepción efectiva y solo entonces el endpoint histórico de finalización puede cambiar el contrato a `FINALIZADO`.

Las renovaciones conservan el mismo contrato y registran cada propuesta con período, canon, condiciones y decisión. Solo una aceptación del arrendatario extiende el período y actualiza el canon futuro; las cuotas existentes no se modifican. Las comprobaciones de reservas, ocupación y renovaciones concurrentes se ejecutan dentro de transacciones con bloqueos consultivos de PostgreSQL, manteniendo la exclusión GiST para períodos `[inicio, fin)`.

Los contratos migrados reciben una ocupación explícita: los activos quedan `OCUPADA`; los finalizados anteriores quedan `DESCONOCIDA`, sin inventar una fecha de entrega. Consulte la documentación v0.8.0 para rutas, estados y limitaciones.

## Invitaciones

Un arrendador puede invitar a un futuro arrendatario para una unidad propia. El token aleatorio dura 24 horas, solo se almacena como SHA-256 y es de un solo uso. Una clave única por unidad y un bloqueo transaccional evitan invitaciones pendientes incompatibles.

Aceptar una invitación habilita la creación posterior del contrato; no lo activa automáticamente. La activación exige condiciones aceptadas y garantía confirmada.

## Cinco reglas DDD

- 5% de descuento en la cuarta cuota después de tres pagos aprobados con dos días de anticipación.
- Mora simple configurable, por defecto 1% diario sobre el canon base.
- Cuotas pagadas inmutables en dominio y PostgreSQL.
- Contratos consecutivos permitidos y períodos superpuestos rechazados, incluso en concurrencia.
- Liquidación idempotente de garantía usando exclusivamente cargos aprobados y no liquidados.

El ciclo de puntualidad se reinicia usando la última cuota que recibió descuento como frontera persistida: el pago de esa cuota no cuenta para la siguiente racha. La liquidación de garantía consulta cargos, calcula importes, persiste la liquidación y marca exclusivamente los cargos incluidos dentro de una sola transacción; las liquidaciones y aprobaciones concurrentes se serializan por contrato.

La construcción de repositorios, servicios externos, casos de uso, controladores y autenticación está centralizada en `src/composicion/crearDependencias.js`. Las capas de presentación reciben estas dependencias por inyección y no importan adaptadores Prisma.

Ejecute `npm run db:seed` para preparar fixtures académicos reproducibles y luego use la carpeta `EVIDENCIAS - CINCO REGLAS DDD` de Postman. Copie los identificadores impresos por el seed a las variables de colección; esto contempla bases creadas por versiones antiguas cuyos UUID de usuario pueden ser distintos.

## Pruebas

```powershell
npm test
npm run test:unit
npm run test:integration
npm run test:api
```

La prueba de integración usa la base configurada en `DATABASE_URL`, crea registros aislados y los elimina al finalizar. La colección está en `postman/Rentify.postman_collection.json`.
