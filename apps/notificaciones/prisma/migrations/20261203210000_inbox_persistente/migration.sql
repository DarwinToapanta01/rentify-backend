-- CreateEnum
CREATE TYPE "EstadoEventoInbox" AS ENUM ('PROCESANDO', 'PROCESADO', 'FALLIDO');

-- CreateTable
CREATE TABLE "EventoInbox" (
    "eventId" UUID NOT NULL,
    "nombreEvento" TEXT NOT NULL,
    "versionEsquema" INTEGER NOT NULL,
    "agregadoId" UUID NOT NULL,
    "estado" "EstadoEventoInbox" NOT NULL DEFAULT 'PROCESANDO',
    "intentos" INTEGER NOT NULL DEFAULT 1,
    "recibidoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "procesadoEn" TIMESTAMP(3),
    "reclamadoHasta" TIMESTAMP(3),
    "reclamadoPor" TEXT,
    "ultimoError" VARCHAR(128),

    CONSTRAINT "EventoInbox_pkey" PRIMARY KEY ("eventId")
);

-- CreateIndex
CREATE INDEX "EventoInbox_estado_reclamadoHasta_idx"
ON "EventoInbox"("estado", "reclamadoHasta");

-- CreateIndex
CREATE INDEX "EventoInbox_nombreEvento_recibidoEn_idx"
ON "EventoInbox"("nombreEvento", "recibidoEn");
