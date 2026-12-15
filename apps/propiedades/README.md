# Rentify Propiedades

Microservicio autónomo para inventario de propiedades y unidades arrendables. Conserva las validaciones DDD del monolito y autoriza cada recurso mediante el UUID del propietario recibido en un contexto interno firmado.

No contiene usuarios, contratos, ocupaciones ni pagos. La disponibilidad contractual continuará temporalmente en el monolito hasta que Arrendamientos publique una proyección o exponga una API estable.

Rutas: `GET/POST /api/v1/propiedades`, `GET/PATCH /api/v1/propiedades/:id`, `GET/POST /api/v1/propiedades/:id/unidades` y `GET/PATCH /api/v1/unidades/:unidadId`.

El servicio no debe exponerse directamente a Internet. El futuro API Gateway verificará Auth0 y firmará el contexto interno usando `INTERNAL_IDENTITY_SECRET`.
