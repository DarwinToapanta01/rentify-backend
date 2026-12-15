CREATE UNIQUE INDEX "invitaciones_unidad_pendiente_idx"
ON "invitaciones" ("unidad_id") WHERE "estado" = 'PENDIENTE';

CREATE UNIQUE INDEX "renovaciones_contrato_pendiente_idx"
ON "renovaciones" ("contrato_id") WHERE "estado" = 'PENDIENTE';
