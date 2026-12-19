ALTER TABLE "documentos_contrato"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  ADD COLUMN "huella_terminos" VARCHAR(64) CHECK ("huella_terminos" ~ '^[0-9a-f]{64}$'),
  ADD COLUMN "anulado_en" TIMESTAMP(3),
  ADD CONSTRAINT "documentos_contrato_contrato_id_version_sha256_key" UNIQUE ("contrato_id", "version", "sha256");

CREATE TYPE "RolFirmaContrato" AS ENUM ('ARRENDADOR', 'ARRENDATARIO');
CREATE TYPE "ModalidadFirmaContrato" AS ENUM ('DIBUJADA', 'CONSENTIMIENTO_ACCESIBLE');
CREATE TYPE "EstadoFirmaContrato" AS ENUM ('REGISTRADA');

CREATE TABLE "firmas_documento" (
  "id" UUID PRIMARY KEY,
  "contrato_id" UUID NOT NULL,
  "documento_version" INTEGER NOT NULL,
  "documento_sha256" VARCHAR(64) NOT NULL,
  "firmante_id" UUID NOT NULL,
  "rol" "RolFirmaContrato" NOT NULL,
  "identidad_externa" VARCHAR(255) NOT NULL CHECK (length("identidad_externa") > 0),
  "metodo_autenticacion" VARCHAR(40) NOT NULL,
  "consentimiento" TEXT NOT NULL CHECK (length("consentimiento") > 0),
  "version_consentimiento" VARCHAR(30) NOT NULL,
  "firmado_en" TIMESTAMP(3) NOT NULL,
  "modalidad" "ModalidadFirmaContrato" NOT NULL,
  "imagen" BYTEA,
  "firma_sha256" VARCHAR(64),
  "confirmacion_accesible" VARCHAR(20),
  "estado" "EstadoFirmaContrato" NOT NULL DEFAULT 'REGISTRADA',
  CONSTRAINT "firmas_documento_version_fkey"
    FOREIGN KEY ("contrato_id", "documento_version", "documento_sha256")
    REFERENCES "documentos_contrato" ("contrato_id", "version", "sha256") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "firmas_documento_contrato_id_firmante_id_key" UNIQUE ("contrato_id", "firmante_id"),
  CONSTRAINT "firmas_documento_contrato_id_rol_key" UNIQUE ("contrato_id", "rol"),
  CONSTRAINT "firmas_documento_modalidad_check" CHECK (
    ("modalidad" = 'DIBUJADA' AND "imagen" IS NOT NULL AND octet_length("imagen") > 0 AND "firma_sha256" IS NOT NULL AND "firma_sha256" ~ '^[0-9a-f]{64}$' AND "confirmacion_accesible" IS NULL)
    OR ("modalidad" = 'CONSENTIMIENTO_ACCESIBLE' AND "imagen" IS NULL AND "firma_sha256" IS NULL AND "confirmacion_accesible" IS NOT NULL AND "confirmacion_accesible" = 'ACEPTO')
  )
);

CREATE TABLE "documentos_firmados" (
  "contrato_id" UUID PRIMARY KEY,
  "documento_version" INTEGER NOT NULL,
  "documento_sha256" VARCHAR(64) NOT NULL,
  "sha256" VARCHAR(64) NOT NULL CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  "emitido_en" TIMESTAMP(3) NOT NULL,
  "contenido" BYTEA NOT NULL CHECK (octet_length("contenido") > 0),
  CONSTRAINT "documentos_firmados_version_fkey"
    FOREIGN KEY ("contrato_id", "documento_version", "documento_sha256")
    REFERENCES "documentos_contrato" ("contrato_id", "version", "sha256") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "documentos_firmados_version_key" UNIQUE ("contrato_id", "documento_version", "documento_sha256")
);

-- Preserve the signed contractual terms while allowing lifecycle state transitions.
CREATE FUNCTION proteger_terminos_firmados() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW."id", NEW."invitacion_id", NEW."unidad_id", NEW."arrendador_id", NEW."inquilino_id", NEW."inicio", NEW."fin", NEW."canon_mensual", NEW."monto_garantia", NEW."dia_vencimiento", NEW."version_terminos")
     IS DISTINCT FROM ROW(OLD."id", OLD."invitacion_id", OLD."unidad_id", OLD."arrendador_id", OLD."inquilino_id", OLD."inicio", OLD."fin", OLD."canon_mensual", OLD."monto_garantia", OLD."dia_vencimiento", OLD."version_terminos")
     AND EXISTS (SELECT 1 FROM "firmas_documento" WHERE "contrato_id" = OLD."id") THEN
    RAISE EXCEPTION 'CONTRATO_FIRMADO_INMUTABLE' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER contratos_terminos_firmados BEFORE UPDATE ON "contratos" FOR EACH ROW EXECUTE FUNCTION proteger_terminos_firmados();

-- Original bytes and metadata are append-only. Annulment is a one-way marker.
CREATE FUNCTION proteger_documento_original() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'DOCUMENTO_INMUTABLE' USING ERRCODE = '23514'; END IF;
  IF ROW(NEW."contrato_id", NEW."version", NEW."sha256", NEW."emitido_en", NEW."contenido", NEW."huella_terminos")
     IS DISTINCT FROM ROW(OLD."contrato_id", OLD."version", OLD."sha256", OLD."emitido_en", OLD."contenido", OLD."huella_terminos")
     OR (OLD."anulado_en" IS NOT NULL AND NEW."anulado_en" IS DISTINCT FROM OLD."anulado_en") THEN
    RAISE EXCEPTION 'DOCUMENTO_INMUTABLE' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER documentos_originales_inmutables BEFORE UPDATE OR DELETE ON "documentos_contrato" FOR EACH ROW EXECUTE FUNCTION proteger_documento_original();

CREATE FUNCTION proteger_evidencia_firma() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'EVIDENCIA_FIRMA_INMUTABLE' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER firmas_inmutables BEFORE UPDATE OR DELETE ON "firmas_documento" FOR EACH ROW EXECUTE FUNCTION proteger_evidencia_firma();
CREATE TRIGGER documentos_firmados_inmutables BEFORE UPDATE OR DELETE ON "documentos_firmados" FOR EACH ROW EXECUTE FUNCTION proteger_evidencia_firma();
