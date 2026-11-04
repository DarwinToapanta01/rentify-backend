# Cinco reglas principales de Rentify

La versión 0.5.0 conecta las reglas del dominio con casos de uso, endpoints HTTP y restricciones PostgreSQL. Las fechas de presentación y revisión de pagos provienen de un reloj del servidor inyectable; el cliente no puede elegirlas.

| Regla | Clase del dominio | Caso de uso | Endpoint de evidencia | Prueba automatizada |
|---|---|---|---|---|
| RN-01 Descuento | `CalculadorDescuentoPuntualidad` | `GestionarCuotasPagos.generarSiguiente` | `POST /contratos/:id/cuotas` | `reglas.test.js`, `reglasNegocioPrisma.test.js` |
| RN-02 Mora | `CalculadorMora` | `aprobarPago`, `consultarMora` | `GET /cuotas/:id/mora` | `reglas.test.js`, `reglasNegocioPrisma.test.js` |
| RN-03 Inmutabilidad | `Cuota.asegurarEditable` | `modificarCanon` | `PATCH /cuotas/:id` | `reglas.test.js`, `contratos.test.js`, integración PostgreSQL |
| RN-04 Disponibilidad | `PeriodoArrendamiento`, `ValidadorDisponibilidad`, `ContratoArrendamiento` | `GestionarContratos.crear` | `POST /contratos` | `contratos.test.js`, `reglasNegocioPrisma.test.js` |
| RN-05 Liquidación | `CalculadorLiquidacionGarantia` | `GestionarLiquidacionGarantia.liquidar` | `POST /contratos/:id/liquidacion-garantia` | `reglas.test.js`, `reglasNegocioPrisma.test.js` |

## RN-01 — Descuento por puntualidad

Al generar una cuota se inspeccionan las tres anteriores. Cada una debe estar `PAGADA`, tener un pago `APROBADO` y haber sido presentada al menos dos días antes del vencimiento. La cuarta recibe 5% sobre el canon base. Al estar la nueva cuota todavía pendiente, la siguiente generación reinicia efectivamente la racha y evita doble descuento.

## RN-02 — Mora simple

`CalculadorMora` calcula `canon base × porcentaje diario × días`, sin capitalización. El porcentaje se configura con `MORA_PORCENTAJE_DIARIO=1`. Para un pago aprobado, el corte es `presentadoEn`, no la fecha administrativa de aprobación. Para una cuota abierta se usa el reloj del servidor.

## RN-03 — Inmutabilidad

`Cuota` rechaza cambios cuando su estado es `PAGADA`. El repositorio solo actualiza cuotas no pagadas y PostgreSQL incluye triggers `Cuota_pagada_inmutable_update` y `Cuota_pagada_inmutable_delete`. El API devuelve HTTP 409.

## RN-04 — Disponibilidad

Los períodos usan semántica `[inicio, fin)`: un contrato que comienza cuando otro termina es válido. El dominio consulta períodos ocupados y PostgreSQL usa una exclusión GiST por unidad y rango, junto con transacciones serializables y bloqueo asesor por unidad.

## RN-05 — Liquidación de garantía

Solo participan cargos `APROBADO` con `liquidadoEn = null`. La devolución es `max(0, garantía - cargos)` y el excedente se registra como saldo pendiente. `LiquidacionGarantia.garantiaId` es único, por lo que repetir la operación devuelve la misma liquidación.

## Flujo contractual

1. Invitación aceptada.
2. Arrendador crea contrato en `PENDIENTE_ACEPTACION`.
3. Arrendatario acepta condiciones.
4. Arrendatario registra garantía y arrendador la confirma.
5. Arrendador activa el contrato.
6. Se generan cuotas cronológicamente; el arrendatario presenta pagos y el arrendador los aprueba o rechaza.
7. El arrendador finaliza el contrato, aprueba cargos documentados y liquida la garantía.

## Evidencias en Postman

1. Ejecute `npm run db:seed` y copie `arrendadorId`, `arrendatarioId`, `contratoPuntualidadId`, `contratoDisponibilidadId` e `invitacionDisponibilidadId` a las variables correspondientes.
2. Inicie la API con `npm run dev` y abra la carpeta `EVIDENCIAS - CINCO REGLAS DDD`.
3. Ejecute las solicitudes en orden. La primera demuestra el rechazo del solapamiento; la segunda reutiliza la invitación y crea un período consecutivo válido.
4. Continúe hasta activar el contrato. Las solicitudes RN-01 usan las tres cuotas históricas creadas por el seed.
5. Finalice con cargos y liquidación. Repita la última solicitud para comprobar idempotencia.

La carpeta está diseñada para una ejecución por conjunto de fixtures. Para repetir desde cero use una base de desarrollo nueva y aplique migraciones y seed; no ejecute `migrate reset` sobre una base con datos que deban conservarse.
