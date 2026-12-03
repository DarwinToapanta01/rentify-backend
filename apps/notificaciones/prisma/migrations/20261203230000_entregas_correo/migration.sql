-- CreateEnum
CREATE TYPE "EstadoEntregaCorreo" AS ENUM ('PREPARADO', 'ENVIANDO', 'ENTREGADO', 'FALLIDO', 'AMBIGUO');

-- CreateTable
CREATE TABLE "EntregaCorreo" (
    "id" UUID NOT NULL,
    "requestedEventId" UUID NOT NULL,
    "deliveryId" UUID NOT NULL,
    "destinatario" TEXT NOT NULL,
    "estado" "EstadoEntregaCorreo" NOT NULL DEFAULT 'PREPARADO',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "retryable" BOOLEAN,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    "intentoIniciadoEn" TIMESTAMP(3),
    "intentoId" UUID,
    "entregadoEn" TIMESTAMP(3),
    "providerMessageId" VARCHAR(128),
    "ultimoError" VARCHAR(64),

    CONSTRAINT "EntregaCorreo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EntregaCorreo_requestedEventId_key" ON "EntregaCorreo"("requestedEventId");

-- CreateIndex
CREATE INDEX "EntregaCorreo_estado_actualizadoEn_idx" ON "EntregaCorreo"("estado", "actualizadoEn");

-- CreateIndex
CREATE INDEX "EntregaCorreo_deliveryId_idx" ON "EntregaCorreo"("deliveryId");
