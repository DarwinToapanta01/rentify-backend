import { RegistroEntregaCorreo } from '../../aplicacion/puertos/RegistroEntregaCorreo.js';
import { ErrorPermanenteEvento } from '../../dominio/errores/ErroresProcesamiento.js';
import { notificationEmailDeliveredV1Schema, notificationEmailFailedV1Schema } from '@rentify/event-contracts';

const seleccionar = {
  id: true, requestedEventId: true, deliveryId: true, destinatario: true,
  estado: true, intentos: true, retryable: true, intentoIniciadoEn: true, intentoId: true,
  providerMessageId: true, entregadoEn: true, ultimoError: true
};

function validarResultado(evento, entrega, tipo) {
  const esquema = tipo === 'entregado' ? notificationEmailDeliveredV1Schema : notificationEmailFailedV1Schema;
  const resultado = esquema.safeParse(evento);
  if (!resultado.success || resultado.data.aggregateId !== entrega.id ||
      resultado.data.data.requestedEventId !== entrega.requestedEventId ||
      resultado.data.data.recipient.email !== entrega.destinatario) {
    throw new Error('EVENTO_RESULTADO_INVALIDO');
  }
  if (tipo === 'entregado' && resultado.data.data.providerMessageId !== entrega.providerMessageId) {
    throw new Error('EVENTO_RESULTADO_INCONSISTENTE');
  }
  if (tipo === 'fallido' && (resultado.data.data.attempt !== entrega.intentos ||
      resultado.data.data.retryable !== entrega.retryable || resultado.data.data.errorCode !== entrega.ultimoError)) {
    throw new Error('EVENTO_RESULTADO_INCONSISTENTE');
  }
  return resultado.data;
}

async function registrarResultado(tx, entrega, evento, fecha, tipo) {
  const payload = validarResultado(evento, entrega, tipo);
  await tx.eventoOutboxNotificacion.create({
    data: {
      id: payload.eventId,
      entregaId: entrega.id,
      nombreEvento: payload.eventName,
      versionEsquema: payload.schemaVersion,
      agregadoId: payload.aggregateId,
      correlationId: payload.correlationId,
      payload,
      creadoEn: fecha,
      proximaPublicacionEn: fecha
    }
  });
}

export class RegistroEntregaCorreoPrisma extends RegistroEntregaCorreo {
  constructor(prisma) { super(); this.prisma = prisma; }

  async preparar(evento, fecha) {
    const entrega = await this.prisma.entregaCorreo.upsert({
      where: { requestedEventId: evento.eventId },
      create: {
        requestedEventId: evento.eventId,
        deliveryId: evento.deliveryId,
        destinatario: evento.data.recipient.email,
        creadoEn: fecha
      },
      update: {},
      select: seleccionar
    });
    if (entrega.deliveryId !== evento.deliveryId || entrega.destinatario !== evento.data.recipient.email) {
      throw new ErrorPermanenteEvento('EVENTO_DUPLICADO_CONFLICTIVO', { codigo: 'EVENTO_DUPLICADO_CONFLICTIVO' });
    }
    return entrega;
  }

  async iniciarIntento(eventId, { intentoId, fecha, maxIntentos, ambiguedadDespuesMs }) {
    return this.prisma.$transaction(async (tx) => {
      const existente = await tx.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
      if (!existente) throw new Error('ENTREGA_NO_PREPARADA');
      if (existente.estado === 'ENVIANDO') {
        const limite = new Date(fecha.getTime() - ambiguedadDespuesMs);
        if (existente.intentoIniciadoEn <= limite) {
          const cambio = await tx.entregaCorreo.updateMany({
            where: { requestedEventId: eventId, estado: 'ENVIANDO', intentoId: existente.intentoId },
            data: { estado: 'AMBIGUO', ultimoError: 'RESULTADO_SMTP_AMBIGUO' }
          });
          if (cambio.count === 1) return { ...existente, estado: 'AMBIGUO', ultimoError: 'RESULTADO_SMTP_AMBIGUO' };
        }
        return { ...existente, estado: 'OCUPADO' };
      }
      if (existente.estado === 'ENTREGADO' || existente.estado === 'AMBIGUO') return existente;
      if (existente.estado === 'FALLIDO' && (!existente.retryable || existente.intentos >= maxIntentos)) return existente;
      const cambio = await tx.entregaCorreo.updateMany({
        where: { requestedEventId: eventId, estado: { in: ['PREPARADO', 'FALLIDO'] }, intentos: { lt: maxIntentos } },
        data: {
          estado: 'ENVIANDO', intentos: { increment: 1 }, intentoIniciadoEn: fecha,
          intentoId, retryable: null, ultimoError: null
        }
      });
      if (cambio.count !== 1) {
        const actual = await tx.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
        return actual.estado === 'ENVIANDO' ? { ...actual, estado: 'OCUPADO' } : actual;
      }
      return tx.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
    });
  }

  async marcarEntregado(eventId, { intentoId, fecha, providerMessageId, eventoResultado }) {
    return this.prisma.$transaction(async (tx) => {
      const actual = await tx.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
      if (!actual) throw new Error('ENTREGA_NO_PREPARADA');
      if (actual.estado === 'ENTREGADO') {
        const existente = await tx.eventoOutboxNotificacion.findUnique({ where: { entregaId: actual.id } });
        if (!existente || actual.providerMessageId !== providerMessageId) throw new Error('RESULTADO_ENTREGA_CONFLICTIVO');
        return actual;
      }
      const cambio = await tx.entregaCorreo.updateMany({
        where: { requestedEventId: eventId, estado: 'ENVIANDO', intentoId },
        data: { estado: 'ENTREGADO', entregadoEn: fecha, providerMessageId, retryable: false, intentoId: null }
      });
      if (cambio.count !== 1) throw new Error('INTENTO_ENTREGA_PERDIDO');
      const final = await tx.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
      await registrarResultado(tx, final, eventoResultado, fecha, 'entregado');
      return final;
    });
  }

  async marcarFallido(eventId, { intentoId, fecha = new Date(), retryable, codigoError, eventoResultado }) {
    return this.prisma.$transaction(async (tx) => {
      const cambio = await tx.entregaCorreo.updateMany({
        where: { requestedEventId: eventId, estado: 'ENVIANDO', intentoId },
        data: { estado: 'FALLIDO', retryable, ultimoError: codigoError.slice(0, 64), intentoId: null }
      });
      if (cambio.count !== 1) throw new Error('INTENTO_ENTREGA_PERDIDO');
      const final = await tx.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
      if (retryable && eventoResultado) throw new Error('RESULTADO_FALLIDO_NO_DEFINITIVO');
      if (!retryable) await registrarResultado(tx, final, eventoResultado, fecha, 'fallido');
      return final;
    });
  }
}
