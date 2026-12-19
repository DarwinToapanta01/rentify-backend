CREATE TABLE "documentos_contrato" (
  "contrato_id" UUID PRIMARY KEY REFERENCES "contratos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "sha256" VARCHAR(64) NOT NULL CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  "emitido_en" TIMESTAMP(3) NOT NULL,
  "contenido" BYTEA NOT NULL CHECK (octet_length("contenido") > 0)
);
