-- Las ocupaciones histÃ³ricas DESCONOCIDA se conservan sin afirmar que sigan activas.
-- Para estados fÃ­sicos conocidos, PostgreSQL impide dos ocupaciones simultÃ¡neas por unidad.
CREATE UNIQUE INDEX "OcupacionContrato_unidad_activa_key"
ON "OcupacionContrato"("unidadId")
WHERE "estado" IN ('OCUPADA', 'ENTREGA_PENDIENTE');
