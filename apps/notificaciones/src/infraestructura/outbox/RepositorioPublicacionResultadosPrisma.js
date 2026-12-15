import { RepositorioPublicacionResultados } from '../../aplicacion/puertos/RepositorioPublicacionResultados.js';

function asegurarUno(resultado) {
  if (resultado.count !== 1) throw new Error('RECLAMACION_OUTBOX_PERDIDA');
}

export class RepositorioPublicacionResultadosPrisma extends RepositorioPublicacionResultados {
  constructor(prisma) { super(); this.prisma = prisma; }

  async reclamarLote({ publicadorId, tamano, vencimientoReclamoSegundos }) {
    return this.prisma.$transaction((tx) => tx.$queryRaw`
      WITH candidatos AS (
        SELECT "id"
        FROM "EventoOutboxNotificacion"
        WHERE (
          "estado" = 'PENDIENTE'::"EstadoOutboxNotificacion"
          AND "proximaPublicacionEn" <= CURRENT_TIMESTAMP
        ) OR (
          "estado" = 'RECLAMADO'::"EstadoOutboxNotificacion"
          AND "reclamadoEn" <= CURRENT_TIMESTAMP - make_interval(secs => ${vencimientoReclamoSegundos})
        )
        ORDER BY "creadoEn" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${tamano}
      )
      UPDATE "EventoOutboxNotificacion" AS evento
      SET "estado" = 'RECLAMADO'::"EstadoOutboxNotificacion",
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
    asegurarUno(await this.prisma.eventoOutboxNotificacion.updateMany({
      where: { id, estado: 'RECLAMADO', reclamadoPor: publicadorId },
      data: { estado: 'PUBLICADO', publicadoEn: fecha, reclamadoEn: null, reclamadoPor: null, ultimoError: null }
    }));
  }

  async reprogramar(id, publicadorId, { proximaPublicacionEn, codigoError }) {
    asegurarUno(await this.prisma.eventoOutboxNotificacion.updateMany({
      where: { id, estado: 'RECLAMADO', reclamadoPor: publicadorId },
      data: { estado: 'PENDIENTE', proximaPublicacionEn, reclamadoEn: null, reclamadoPor: null,
        ultimoError: codigoError.slice(0, 128) }
    }));
  }

  async marcarFallido(id, publicadorId, codigoError) {
    asegurarUno(await this.prisma.eventoOutboxNotificacion.updateMany({
      where: { id, estado: 'RECLAMADO', reclamadoPor: publicadorId },
      data: { estado: 'FALLIDO', reclamadoEn: null, reclamadoPor: null, ultimoError: codigoError.slice(0, 128) }
    }));
  }
}
