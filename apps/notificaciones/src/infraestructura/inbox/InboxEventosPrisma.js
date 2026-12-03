import { InboxEventos } from '../../aplicacion/puertos/InboxEventos.js';

export class InboxEventosPrisma extends InboxEventos {
  constructor(prisma) {
    super();
    this.prisma = prisma;
  }

  async reclamar(evento, { reclamacionId, ahora, reclamadoHasta }) {
    return this.prisma.$transaction(async (tx) => {
      const insertados = await tx.$queryRaw`
        INSERT INTO "EventoInbox" (
          "eventId", "nombreEvento", "versionEsquema", "agregadoId",
          "estado", "intentos", "recibidoEn", "reclamadoHasta", "reclamadoPor"
        ) VALUES (
          ${evento.eventId}::uuid, ${evento.eventName}, ${evento.schemaVersion}, ${evento.aggregateId}::uuid,
          'PROCESANDO'::"EstadoEventoInbox", 1, ${ahora}, ${reclamadoHasta}, ${reclamacionId}
        )
        ON CONFLICT ("eventId") DO NOTHING
        RETURNING "eventId"
      `;
      if (insertados.length) return { estado: 'adquirido', intentos: 1 };

      const recuperados = await tx.$queryRaw`
        UPDATE "EventoInbox"
        SET "estado" = 'PROCESANDO'::"EstadoEventoInbox",
            "intentos" = "intentos" + 1,
            "reclamadoHasta" = ${reclamadoHasta},
            "reclamadoPor" = ${reclamacionId},
            "ultimoError" = NULL
        WHERE "eventId" = ${evento.eventId}::uuid
          AND (
            "estado" = 'FALLIDO'::"EstadoEventoInbox"
            OR ("estado" = 'PROCESANDO'::"EstadoEventoInbox" AND "reclamadoHasta" <= ${ahora})
          )
        RETURNING "intentos"
      `;
      if (recuperados.length) return { estado: 'adquirido', intentos: recuperados[0].intentos };

      const existente = await tx.eventoInbox.findUnique({
        where: { eventId: evento.eventId },
        select: { estado: true, reclamadoHasta: true }
      });
      if (existente?.estado === 'PROCESADO') return { estado: 'duplicado' };
      return { estado: 'ocupado', reclamadoHasta: existente?.reclamadoHasta ?? reclamadoHasta };
    });
  }

  async marcarProcesado(eventId, reclamacionId, fecha) {
    const resultado = await this.prisma.eventoInbox.updateMany({
      where: { eventId, estado: 'PROCESANDO', reclamadoPor: reclamacionId },
      data: {
        estado: 'PROCESADO',
        procesadoEn: fecha,
        reclamadoHasta: null,
        reclamadoPor: null,
        ultimoError: null
      }
    });
    if (resultado.count !== 1) throw new Error('RECLAMACION_INBOX_PERDIDA');
  }

  async marcarFallido(eventId, reclamacionId, codigoError) {
    const resultado = await this.prisma.eventoInbox.updateMany({
      where: { eventId, estado: 'PROCESANDO', reclamadoPor: reclamacionId },
      data: {
        estado: 'FALLIDO',
        reclamadoHasta: null,
        reclamadoPor: null,
        ultimoError: codigoError.slice(0, 128)
      }
    });
    if (resultado.count !== 1) throw new Error('RECLAMACION_INBOX_PERDIDA');
  }
}
