-- Align defaults and optional contract relation with the Prisma data model.
ALTER TABLE "Invitacion"
  ALTER COLUMN "nombreDestinatario" DROP DEFAULT,
  ALTER COLUMN "apellidoDestinatario" DROP DEFAULT,
  ALTER COLUMN "actualizadoEn" DROP DEFAULT;

ALTER TABLE "Invitacion" DROP CONSTRAINT "Invitacion_contratoId_fkey";
ALTER TABLE "Invitacion" ADD CONSTRAINT "Invitacion_contratoId_fkey"
  FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE SET NULL ON UPDATE CASCADE;
