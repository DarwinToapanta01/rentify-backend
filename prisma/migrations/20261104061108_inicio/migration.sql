-- CreateEnum
CREATE TYPE "RolUsuario" AS ENUM ('ARRENDADOR', 'ARRENDATARIO');

-- CreateEnum
CREATE TYPE "TipoPropiedad" AS ENUM ('EDIFICIO', 'CASA', 'COMPLEJO_COMERCIAL', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoUnidad" AS ENUM ('HABITACION', 'DEPARTAMENTO', 'OFICINA', 'LOCAL', 'CASA_COMPLETA');

-- CreateEnum
CREATE TYPE "EstadoContrato" AS ENUM ('BORRADOR', 'PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO', 'FINALIZADO', 'RECHAZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "EstadoCuota" AS ENUM ('PENDIENTE', 'EN_REVISION', 'VENCIDA', 'PAGADA');

-- CreateEnum
CREATE TYPE "EstadoPago" AS ENUM ('PENDIENTE_APROBACION', 'APROBADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "MedioPago" AS ENUM ('EFECTIVO', 'TRANSFERENCIA');

-- CreateEnum
CREATE TYPE "EstadoInvitacion" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'EXPIRADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "EstadoCargo" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" UUID NOT NULL,
    "identidadExterna" TEXT,
    "nombre" TEXT NOT NULL,
    "apellido" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "celular" TEXT,
    "rol" "RolUsuario" NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Propiedad" (
    "id" UUID NOT NULL,
    "arrendadorId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoPropiedad" NOT NULL,
    "direccion" TEXT NOT NULL,
    "descripcion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Propiedad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnidadArrendable" (
    "id" UUID NOT NULL,
    "propiedadId" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "tipo" "TipoUnidad" NOT NULL,
    "piso" TEXT,
    "descripcion" TEXT,
    "canonBase" DECIMAL(12,2) NOT NULL,
    "habilitada" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "UnidadArrendable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitacion" (
    "id" UUID NOT NULL,
    "destinatarioId" UUID,
    "correo" TEXT NOT NULL,
    "hashToken" TEXT NOT NULL,
    "venceEn" TIMESTAMP(3) NOT NULL,
    "aceptadaEn" TIMESTAMP(3),
    "estado" "EstadoInvitacion" NOT NULL DEFAULT 'PENDIENTE',
    "contratoId" UUID NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invitacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contrato" (
    "id" UUID NOT NULL,
    "unidadId" UUID NOT NULL,
    "inquilinoId" UUID,
    "inicio" DATE NOT NULL,
    "fin" DATE NOT NULL,
    "canonMensual" DECIMAL(12,2) NOT NULL,
    "montoGarantia" DECIMAL(12,2) NOT NULL,
    "diaVencimiento" INTEGER NOT NULL,
    "estado" "EstadoContrato" NOT NULL DEFAULT 'BORRADOR',
    "versionTerminos" TEXT,
    "aceptadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cuota" (
    "id" UUID NOT NULL,
    "contratoId" UUID NOT NULL,
    "periodo" TEXT NOT NULL,
    "venceEn" DATE NOT NULL,
    "canonBase" DECIMAL(12,2) NOT NULL,
    "descuento" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "moraConfirmada" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "estado" "EstadoCuota" NOT NULL DEFAULT 'PENDIENTE',
    "pagadaEn" TIMESTAMP(3),

    CONSTRAINT "Cuota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pago" (
    "id" UUID NOT NULL,
    "cuotaId" UUID NOT NULL,
    "inquilinoId" UUID NOT NULL,
    "medio" "MedioPago" NOT NULL,
    "importe" DECIMAL(12,2) NOT NULL,
    "estado" "EstadoPago" NOT NULL DEFAULT 'PENDIENTE_APROBACION',
    "fechaDeclarada" TIMESTAMP(3) NOT NULL,
    "presentadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revisadoEn" TIMESTAMP(3),
    "observacion" TEXT,
    "comprobanteClave" TEXT,

    CONSTRAINT "Pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Garantia" (
    "id" UUID NOT NULL,
    "contratoId" UUID NOT NULL,
    "importeRecibido" DECIMAL(12,2) NOT NULL,
    "confirmadoEn" TIMESTAMP(3),
    "medio" "MedioPago",
    "claveComprobante" TEXT,

    CONSTRAINT "Garantia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CargoMantenimiento" (
    "id" UUID NOT NULL,
    "contratoId" UUID NOT NULL,
    "descripcion" TEXT NOT NULL,
    "importe" DECIMAL(12,2) NOT NULL,
    "estado" "EstadoCargo" NOT NULL DEFAULT 'PENDIENTE',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CargoMantenimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiquidacionGarantia" (
    "id" UUID NOT NULL,
    "garantiaId" UUID NOT NULL,
    "montoCargos" DECIMAL(12,2) NOT NULL,
    "montoDevolucion" DECIMAL(12,2) NOT NULL,
    "saldoPendiente" DECIMAL(12,2) NOT NULL,
    "calculadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LiquidacionGarantia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notificacion" (
    "id" UUID NOT NULL,
    "destinatario" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "asunto" TEXT NOT NULL,
    "contenido" TEXT NOT NULL,
    "enviadaEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Auditoria" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT NOT NULL,
    "detalle" JSONB,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_identidadExterna_key" ON "Usuario"("identidadExterna");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_correo_key" ON "Usuario"("correo");

-- CreateIndex
CREATE INDEX "Propiedad_arrendadorId_idx" ON "Propiedad"("arrendadorId");

-- CreateIndex
CREATE INDEX "UnidadArrendable_propiedadId_idx" ON "UnidadArrendable"("propiedadId");

-- CreateIndex
CREATE UNIQUE INDEX "UnidadArrendable_propiedadId_codigo_key" ON "UnidadArrendable"("propiedadId", "codigo");

-- CreateIndex
CREATE UNIQUE INDEX "Invitacion_hashToken_key" ON "Invitacion"("hashToken");

-- CreateIndex
CREATE UNIQUE INDEX "Invitacion_contratoId_key" ON "Invitacion"("contratoId");

-- CreateIndex
CREATE INDEX "Contrato_unidadId_estado_inicio_fin_idx" ON "Contrato"("unidadId", "estado", "inicio", "fin");

-- CreateIndex
CREATE UNIQUE INDEX "Cuota_contratoId_periodo_key" ON "Cuota"("contratoId", "periodo");

-- CreateIndex
CREATE INDEX "Pago_cuotaId_estado_idx" ON "Pago"("cuotaId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "Garantia_contratoId_key" ON "Garantia"("contratoId");

-- CreateIndex
CREATE UNIQUE INDEX "LiquidacionGarantia_garantiaId_key" ON "LiquidacionGarantia"("garantiaId");

-- AddForeignKey
ALTER TABLE "Propiedad" ADD CONSTRAINT "Propiedad_arrendadorId_fkey" FOREIGN KEY ("arrendadorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnidadArrendable" ADD CONSTRAINT "UnidadArrendable_propiedadId_fkey" FOREIGN KEY ("propiedadId") REFERENCES "Propiedad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitacion" ADD CONSTRAINT "Invitacion_destinatarioId_fkey" FOREIGN KEY ("destinatarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitacion" ADD CONSTRAINT "Invitacion_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "UnidadArrendable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_inquilinoId_fkey" FOREIGN KEY ("inquilinoId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cuota" ADD CONSTRAINT "Cuota_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pago" ADD CONSTRAINT "Pago_cuotaId_fkey" FOREIGN KEY ("cuotaId") REFERENCES "Cuota"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pago" ADD CONSTRAINT "Pago_inquilinoId_fkey" FOREIGN KEY ("inquilinoId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Garantia" ADD CONSTRAINT "Garantia_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoMantenimiento" ADD CONSTRAINT "CargoMantenimiento_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiquidacionGarantia" ADD CONSTRAINT "LiquidacionGarantia_garantiaId_fkey" FOREIGN KEY ("garantiaId") REFERENCES "Garantia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
