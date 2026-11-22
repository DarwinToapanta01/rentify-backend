CREATE TYPE "EstadoRenovacion" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA');
CREATE TYPE "EstadoOcupacion" AS ENUM ('DESCONOCIDA', 'OCUPADA', 'ENTREGA_PENDIENTE', 'ENTREGADA');

CREATE TABLE "RenovacionContrato" (
  "id" UUID NOT NULL,
  "contratoId" UUID NOT NULL,
  "arrendadorId" UUID NOT NULL,
  "inquilinoId" UUID NOT NULL,
  "inicioAnterior" DATE NOT NULL,
  "finAnterior" DATE NOT NULL,
  "inicioPropuesto" DATE NOT NULL,
  "finPropuesto" DATE NOT NULL,
  "canonAnterior" DECIMAL(12,2) NOT NULL,
  "canonPropuesto" DECIMAL(12,2) NOT NULL,
  "versionTerminos" TEXT,
  "estado" "EstadoRenovacion" NOT NULL DEFAULT 'PENDIENTE',
  "propuestaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "aceptadaEn" TIMESTAMP(3),
  "rechazadaEn" TIMESTAMP(3),
  "actualizadoEn" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RenovacionContrato_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RenovacionContrato_periodo_valido" CHECK ("inicioPropuesto" < "finPropuesto")
);

CREATE TABLE "OcupacionContrato" (
  "id" UUID NOT NULL,
  "contratoId" UUID NOT NULL,
  "unidadId" UUID NOT NULL,
  "estado" "EstadoOcupacion" NOT NULL,
  "ocupadaEn" TIMESTAMP(3),
  "solicitadaEn" TIMESTAMP(3),
  "solicitadaPorId" UUID,
  "entregadaEn" TIMESTAMP(3),
  "confirmadaPorId" UUID,
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizadoEn" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OcupacionContrato_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OcupacionContrato_entrega_consistente" CHECK (
    "estado" <> 'ENTREGADA' OR ("entregadaEn" IS NOT NULL AND "confirmadaPorId" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX "OcupacionContrato_contratoId_key" ON "OcupacionContrato"("contratoId");
CREATE INDEX "OcupacionContrato_unidadId_estado_idx" ON "OcupacionContrato"("unidadId", "estado");
CREATE INDEX "RenovacionContrato_contratoId_estado_propuestaEn_idx" ON "RenovacionContrato"("contratoId", "estado", "propuestaEn");
CREATE INDEX "RenovacionContrato_arrendadorId_estado_idx" ON "RenovacionContrato"("arrendadorId", "estado");
CREATE INDEX "RenovacionContrato_inquilinoId_estado_idx" ON "RenovacionContrato"("inquilinoId", "estado");
CREATE UNIQUE INDEX "RenovacionContrato_pendiente_unica" ON "RenovacionContrato"("contratoId") WHERE "estado" = 'PENDIENTE';

ALTER TABLE "RenovacionContrato" ADD CONSTRAINT "RenovacionContrato_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RenovacionContrato" ADD CONSTRAINT "RenovacionContrato_arrendadorId_fkey" FOREIGN KEY ("arrendadorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RenovacionContrato" ADD CONSTRAINT "RenovacionContrato_inquilinoId_fkey" FOREIGN KEY ("inquilinoId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OcupacionContrato" ADD CONSTRAINT "OcupacionContrato_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OcupacionContrato" ADD CONSTRAINT "OcupacionContrato_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "UnidadArrendable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OcupacionContrato" ADD CONSTRAINT "OcupacionContrato_solicitadaPorId_fkey" FOREIGN KEY ("solicitadaPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OcupacionContrato" ADD CONSTRAINT "OcupacionContrato_confirmadaPorId_fkey" FOREIGN KEY ("confirmadaPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Política histórica conservadora: no se inventan fechas de ocupación o entrega.
INSERT INTO "OcupacionContrato" ("id", "contratoId", "unidadId", "estado", "creadoEn", "actualizadoEn")
SELECT md5(c."id"::text || ':ocupacion:v080')::uuid, c."id", c."unidadId",
  CASE WHEN c."estado" = 'ACTIVO' THEN 'OCUPADA'::"EstadoOcupacion" ELSE 'DESCONOCIDA'::"EstadoOcupacion" END,
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Contrato" c
WHERE c."estado" IN ('ACTIVO', 'FINALIZADO');
