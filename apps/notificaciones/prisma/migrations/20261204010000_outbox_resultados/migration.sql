-- CreateEnum
CREATE TYPE "EstadoOutboxNotificacion" AS ENUM ('PENDIENTE', 'RECLAMADO', 'PUBLICADO', 'FALLIDO');

-- CreateTable
CREATE TABLE "EventoOutboxNotificacion" (
    "id" UUID NOT NULL,
    "entregaId" UUID NOT NULL,
    "nombreEvento" TEXT NOT NULL,
    "versionEsquema" INTEGER NOT NULL,
    "agregadoId" UUID NOT NULL,
    "correlationId" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "estado" "EstadoOutboxNotificacion" NOT NULL DEFAULT 'PENDIENTE',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "proximaPublicacionEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reclamadoEn" TIMESTAMP(3),
    "reclamadoPor" TEXT,
    "publicadoEn" TIMESTAMP(3),
    "ultimoError" VARCHAR(128),

    CONSTRAINT "EventoOutboxNotificacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EventoOutboxNotificacion_entregaId_key" ON "EventoOutboxNotificacion"("entregaId");

-- CreateIndex
CREATE INDEX "EventoOutboxNotificacion_estado_proximaPublicacionEn_creadoEn_idx" ON "EventoOutboxNotificacion"("estado", "proximaPublicacionEn", "creadoEn");

-- CreateIndex
CREATE INDEX "EventoOutboxNotificacion_estado_reclamadoEn_idx" ON "EventoOutboxNotificacion"("estado", "reclamadoEn");

-- CreateIndex
CREATE INDEX "EventoOutboxNotificacion_nombreEvento_creadoEn_idx" ON "EventoOutboxNotificacion"("nombreEvento", "creadoEn");

-- AddForeignKey
ALTER TABLE "EventoOutboxNotificacion" ADD CONSTRAINT "EventoOutboxNotificacion_entregaId_fkey" FOREIGN KEY ("entregaId") REFERENCES "EntregaCorreo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
