ALTER TABLE "contratos_financieros" ADD COLUMN "inicio" DATE;
ALTER TABLE "contratos_financieros" ADD COLUMN "fin" DATE;
ALTER TABLE "contratos_financieros" ADD CONSTRAINT "contrato_financiero_periodo_valido" CHECK ("inicio" IS NULL OR "fin" IS NULL OR "fin" > "inicio");
