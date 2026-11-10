ALTER TABLE "Usuario"
ADD COLUMN "capacidades" "RolUsuario"[] NOT NULL
DEFAULT ARRAY['ARRENDADOR', 'ARRENDATARIO']::"RolUsuario"[];

-- Los usuarios existentes conservan exactamente su permiso anterior.
UPDATE "Usuario"
SET "capacidades" = ARRAY["rol"]::"RolUsuario"[];

-- Defensa de persistencia contra contratos entre la misma identidad local.
ALTER TABLE "Contrato"
ADD CONSTRAINT "Contrato_partes_distintas"
CHECK ("inquilinoId" IS NULL OR "arrendadorId" <> "inquilinoId");
