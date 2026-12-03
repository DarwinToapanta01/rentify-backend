import { RepositorioPublicacionOutbox } from '../../aplicacion/puertos/RepositorioPublicacionOutbox.js';

export class RepositorioPublicacionOutboxPrisma extends RepositorioPublicacionOutbox {
  constructor(prisma) {
    super();
    this.prisma = prisma;
  }

  async reclamarLote({ publicadorId, tamano, vencimientoReclamoSegundos }) {
    return this.prisma.$transaction((tx) => tx.$queryRaw`
      WITH candidatos AS (
        SELECT "id"
        FROM "EventoOutbox"
        WHERE (
          "estado" = 'PENDIENTE'::"EstadoEventoOutbox"
          AND "proximaPublicacionEn" <= CURRENT_TIMESTAMP
        ) OR (
          "estado" = 'RECLAMADO'::"EstadoEventoOutbox"
          AND "reclamadoEn" <= CURRENT_TIMESTAMP - make_interval(secs => ${vencimientoReclamoSegundos})
        )
        ORDER BY "creadoEn" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${tamano}
      )
      UPDATE "EventoOutbox" AS evento
      SET "estado" = 'RECLAMADO'::"EstadoEventoOutbox",
          "reclamadoEn" = CURRENT_TIMESTAMP,
          "reclamadoPor" = ${publicadorId},
          "intentos" = evento."intentos" + 1
      FROM candidatos
      WHERE evento."id" = candidatos."id"
      RETURNING evento."id", evento."nombreEvento", evento."versionEsquema",
                evento."payload", evento."intentos", evento."correlationId"
    `);
  }

  async marcarPublicado(id, publicadorId, fecha) {
    return this.prisma.eventoOutbox.updateMany({
      where: { id, estado: 'RECLAMADO', reclamadoPor: publicadorId },
      data: {
        estado: 'PUBLICADO',
        publicadoEn: fecha,
        reclamadoEn: null,
        reclamadoPor: null,
        ultimoError: null
      }
    });
  }

  async reprogramar(id, publicadorId, { proximaPublicacionEn, codigoError }) {
    return this.prisma.eventoOutbox.updateMany({
      where: { id, estado: 'RECLAMADO', reclamadoPor: publicadorId },
      data: {
        estado: 'PENDIENTE',
        proximaPublicacionEn,
        reclamadoEn: null,
        reclamadoPor: null,
        ultimoError: codigoError.slice(0, 128)
      }
    });
  }

  async marcarFallido(id, publicadorId, codigoError) {
    return this.prisma.eventoOutbox.updateMany({
      where: { id, estado: 'RECLAMADO', reclamadoPor: publicadorId },
      data: {
        estado: 'FALLIDO',
        reclamadoEn: null,
        reclamadoPor: null,
        ultimoError: codigoError.slice(0, 128)
      }
    });
  }
}
