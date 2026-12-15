-- CreateEnum
CREATE TYPE "TipoPropiedad" AS ENUM ('EDIFICIO', 'CASA', 'COMPLEJO_COMERCIAL', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoUnidad" AS ENUM ('HABITACION', 'DEPARTAMENTO', 'OFICINA', 'LOCAL', 'CASA_COMPLETA');

-- CreateTable
CREATE TABLE "Propiedad" (
    "id" UUID NOT NULL,
    "propietarioId" UUID NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "tipo" "TipoPropiedad" NOT NULL,
    "direccion" VARCHAR(250) NOT NULL,
    "descripcion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Propiedad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnidadArrendable" (
    "id" UUID NOT NULL,
    "propiedadId" UUID NOT NULL,
    "codigo" VARCHAR(20) NOT NULL,
    "tipo" "TipoUnidad" NOT NULL,
    "piso" VARCHAR(30),
    "descripcion" TEXT,
    "canonBase" DECIMAL(12,2) NOT NULL,
    "habilitada" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UnidadArrendable_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Propiedad_propietarioId_creadoEn_idx" ON "Propiedad"("propietarioId", "creadoEn");
CREATE UNIQUE INDEX "UnidadArrendable_propiedadId_codigo_key" ON "UnidadArrendable"("propiedadId", "codigo");
CREATE INDEX "UnidadArrendable_propiedadId_habilitada_idx" ON "UnidadArrendable"("propiedadId", "habilitada");
ALTER TABLE "UnidadArrendable" ADD CONSTRAINT "UnidadArrendable_propiedadId_fkey" FOREIGN KEY ("propiedadId") REFERENCES "Propiedad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
