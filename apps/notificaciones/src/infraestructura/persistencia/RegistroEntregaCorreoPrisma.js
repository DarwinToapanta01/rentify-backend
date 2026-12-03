import { RegistroEntregaCorreo } from '../../aplicacion/puertos/RegistroEntregaCorreo.js';
import { ErrorPermanenteEvento } from '../../dominio/errores/ErroresProcesamiento.js';

const seleccionar = {
  id: true, requestedEventId: true, deliveryId: true, destinatario: true,
  estado: true, intentos: true, retryable: true, intentoIniciadoEn: true, intentoId: true,
  providerMessageId: true, entregadoEn: true, ultimoError: true
};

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

  async marcarEntregado(eventId, { intentoId, fecha, providerMessageId }) {
    const cambio = await this.prisma.entregaCorreo.updateMany({
      where: { requestedEventId: eventId, estado: 'ENVIANDO', intentoId },
      data: { estado: 'ENTREGADO', entregadoEn: fecha, providerMessageId, retryable: false, intentoId: null }
    });
    if (cambio.count !== 1) throw new Error('INTENTO_ENTREGA_PERDIDO');
    return this.prisma.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
  }

  async marcarFallido(eventId, { intentoId, retryable, codigoError }) {
    const cambio = await this.prisma.entregaCorreo.updateMany({
      where: { requestedEventId: eventId, estado: 'ENVIANDO', intentoId },
      data: { estado: 'FALLIDO', retryable, ultimoError: codigoError.slice(0, 64), intentoId: null }
    });
    if (cambio.count !== 1) throw new Error('INTENTO_ENTREGA_PERDIDO');
    return this.prisma.entregaCorreo.findUnique({ where: { requestedEventId: eventId }, select: seleccionar });
  }
}
