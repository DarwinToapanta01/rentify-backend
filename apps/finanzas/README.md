# Finanzas

Servicio autónomo para cuotas, pagos, mora, descuento de puntualidad, garantías, cargos y liquidación. Mantiene una proyección local del contrato sincronizada mediante la API firmada de Arrendamientos; nunca consulta su base.

- RN-01: descuento del 5% tras tres pagos aprobados con al menos dos días de anticipación.
- RN-02: mora simple configurable, sin capitalización.
- RN-03: cuota pagada inmutable en dominio y trigger PostgreSQL.
- RN-05: liquidación transaccional e idempotente, usando solo cargos aprobados.

No integra proveedores de pago externos.
