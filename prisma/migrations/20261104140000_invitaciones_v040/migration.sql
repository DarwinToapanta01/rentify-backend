-- CreateEnum
CREATE TYPE "EstadoEnvioInvitacion" AS ENUM ('PENDIENTE', 'ENVIADO', 'FALLIDO');

-- ExtendTable preserving invitations created by previous versions.
ALTER TABLE "Invitacion"
  ADD COLUMN "unidadId" UUID,
  ADD COLUMN "arrendadorId" UUID,
  ADD COLUMN "nombreDestinatario" TEXT NOT NULL DEFAULT 'Destinatario',
  ADD COLUMN "apellidoDestinatario" TEXT NOT NULL DEFAULT 'Rentify',
  ADD COLUMN "celular" TEXT,
  ADD COLUMN "claveReserva" TEXT,
  ADD COLUMN "rechazadaEn" TIMESTAMP(3),
  ADD COLUMN "canceladaEn" TIMESTAMP(3),
  ADD COLUMN "estadoEnvio" "EstadoEnvioInvitacion" NOT NULL DEFAULT 'PENDIENTE',
  ADD COLUMN "intentosEnvio" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "ultimoIntentoEnvio" TIMESTAMP(3),
  ADD COLUMN "enviadoEn" TIMESTAMP(3),
  ADD COLUMN "errorUltimoEnvio" TEXT,
  ADD COLUMN "actualizadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "Invitacion" i
SET "unidadId" = c."unidadId",
    "arrendadorId" = p."arrendadorId",
    "nombreDestinatario" = COALESCE(u."nombre", i."nombreDestinatario"),
    "apellidoDestinatario" = COALESCE(u."apellido", i."apellidoDestinatario")
FROM "Contrato" c
JOIN "UnidadArrendable" ua ON ua."id" = c."unidadId"
JOIN "Propiedad" p ON p."id" = ua."propiedadId"
LEFT JOIN "Usuario" u ON u."id" = c."inquilinoId"
WHERE i."contratoId" = c."id";

ALTER TABLE "Invitacion"
  ALTER COLUMN "unidadId" SET NOT NULL,
  ALTER COLUMN "arrendadorId" SET NOT NULL,
  ALTER COLUMN "contratoId" DROP NOT NULL;

CREATE UNIQUE INDEX "Invitacion_claveReserva_key" ON "Invitacion"("claveReserva");
CREATE INDEX "Invitacion_arrendadorId_creadoEn_idx" ON "Invitacion"("arrendadorId", "creadoEn");
CREATE INDEX "Invitacion_destinatarioId_creadoEn_idx" ON "Invitacion"("destinatarioId", "creadoEn");
CREATE INDEX "Invitacion_correo_estado_idx" ON "Invitacion"("correo", "estado");
CREATE INDEX "Invitacion_unidadId_estado_idx" ON "Invitacion"("unidadId", "estado");

ALTER TABLE "Invitacion" ADD CONSTRAINT "Invitacion_unidadId_fkey"
  FOREIGN KEY ("unidadId") REFERENCES "UnidadArrendable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invitacion" ADD CONSTRAINT "Invitacion_arrendadorId_fkey"
  FOREIGN KEY ("arrendadorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
