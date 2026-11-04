-- Contract ownership and audit fields.
ALTER TABLE "Contrato" ADD COLUMN "arrendadorId" UUID;
UPDATE "Contrato" c
SET "arrendadorId" = p."arrendadorId"
FROM "UnidadArrendable" u
JOIN "Propiedad" p ON p."id" = u."propiedadId"
WHERE c."unidadId" = u."id";
ALTER TABLE "Contrato" ALTER COLUMN "arrendadorId" SET NOT NULL;
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_arrendadorId_fkey"
  FOREIGN KEY ("arrendadorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Contrato_arrendadorId_estado_idx" ON "Contrato"("arrendadorId", "estado");
CREATE INDEX "Contrato_inquilinoId_estado_idx" ON "Contrato"("inquilinoId", "estado");

ALTER TABLE "Cuota" ADD COLUMN "actualizadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Cuota" ALTER COLUMN "actualizadoEn" DROP DEFAULT;
ALTER TABLE "Pago" ADD COLUMN "referencia" TEXT;
ALTER TABLE "Garantia" ADD COLUMN "referencia" TEXT;
ALTER TABLE "CargoMantenimiento" ADD COLUMN "aprobadoEn" TIMESTAMP(3), ADD COLUMN "liquidadoEn" TIMESTAMP(3);

-- RN-04: [inicio, fin) permite contratos consecutivos pero no superpuestos.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_unidad_periodo_no_solapado"
  EXCLUDE USING gist (
    "unidadId" WITH =,
    daterange("inicio", "fin", '[)') WITH &&
  ) WHERE ("estado" IN ('PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO'));

-- RN-03: una cuota que ya estaba PAGADA no admite UPDATE ni DELETE.
CREATE OR REPLACE FUNCTION proteger_cuota_pagada() RETURNS trigger AS $$
BEGIN
  IF OLD."estado" = 'PAGADA' THEN
    RAISE EXCEPTION 'CUOTA_PAGADA_INMUTABLE' USING ERRCODE = 'P0001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Cuota_pagada_inmutable_update"
BEFORE UPDATE ON "Cuota"
FOR EACH ROW EXECUTE FUNCTION proteger_cuota_pagada();

CREATE TRIGGER "Cuota_pagada_inmutable_delete"
BEFORE DELETE ON "Cuota"
FOR EACH ROW EXECUTE FUNCTION proteger_cuota_pagada();
