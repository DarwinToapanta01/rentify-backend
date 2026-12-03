-- CreateEnum
CREATE TYPE "EstadoEventoOutbox" AS ENUM ('PENDIENTE', 'RECLAMADO', 'PUBLICADO', 'FALLIDO');

-- CreateTable
CREATE TABLE "EventoOutbox" (
    "id" UUID NOT NULL,
    "nombreEvento" TEXT NOT NULL,
    "versionEsquema" INTEGER NOT NULL,
    "agregadoId" UUID NOT NULL,
    "versionAgregado" INTEGER,
    "correlationId" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "estado" "EstadoEventoOutbox" NOT NULL DEFAULT 'PENDIENTE',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "proximaPublicacionEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reclamadoEn" TIMESTAMP(3),
    "reclamadoPor" TEXT,
    "publicadoEn" TIMESTAMP(3),
    "ultimoError" VARCHAR(128),

    CONSTRAINT "EventoOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventoOutbox_estado_proximaPublicacionEn_creadoEn_idx"
ON "EventoOutbox"("estado", "proximaPublicacionEn", "creadoEn");

-- CreateIndex
CREATE INDEX "EventoOutbox_estado_reclamadoEn_idx"
ON "EventoOutbox"("estado", "reclamadoEn");
