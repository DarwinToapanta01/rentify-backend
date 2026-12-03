import { randomUUID } from 'node:crypto';
import { invitationEmailRequestedV1Schema } from '@rentify/event-contracts';
import { ErrorPermanenteEvento, ErrorTransitorioEvento } from '../../dominio/errores/ErroresProcesamiento.js';

export class ProcesarSolicitudCorreo {
  constructor({ inbox, procesarCorreo = { ejecutar: async (evento) => ({ estado: 'procesado', deliveryId: evento.deliveryId }) },
    duracionReclamoMs, logger = console, reloj = () => new Date(), generarId = randomUUID,
    esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }) {
    Object.assign(this, { inbox, procesarCorreo, duracionReclamoMs, logger, reloj, generarId, esperar });
  }
  async ejecutar(contenido) {
    const resultado = invitationEmailRequestedV1Schema.safeParse(contenido);
    if (!resultado.success) throw new ErrorPermanenteEvento('CONTRATO_EMAIL_REQUESTED_INVALIDO');
    const evento = resultado.data;
    const reclamacionId = this.generarId();
    let reclamacion;
    do {
      const ahora = this.reloj();
      try {
        reclamacion = await this.inbox.reclamar(evento, { reclamacionId, ahora,
          reclamadoHasta: new Date(ahora.getTime() + this.duracionReclamoMs) });
      } catch (error) {
        throw new ErrorTransitorioEvento('INBOX_NO_DISPONIBLE', { cause: error, codigo: 'INBOX_NO_DISPONIBLE' });
      }
      if (reclamacion.estado === 'duplicado') {
        this.logger.info('Evento ya procesado omitido', { eventId: evento.eventId, deliveryId: evento.deliveryId });
        return { estado: 'duplicado', deliveryId: evento.deliveryId };
      }
      if (reclamacion.estado === 'ocupado') {
        const demora = Math.max(10, Math.min(this.duracionReclamoMs,
          reclamacion.reclamadoHasta.getTime() - this.reloj().getTime() + 1));
        await this.esperar(demora);
      }
    } while (reclamacion.estado === 'ocupado');
    try {
      const resultadoCorreo = await this.procesarCorreo.ejecutar(evento);
      await this.inbox.marcarProcesado(evento.eventId, reclamacionId, this.reloj());
      return resultadoCorreo;
    } catch (error) {
      try {
        await this.inbox.marcarFallido(evento.eventId, reclamacionId,
          String(error?.codigo ?? 'PROCESAMIENTO_CORREO_FALLIDO').slice(0, 128));
      } catch { /* La siguiente entrega reconciliará una confirmación ambigua. */ }
      if (error instanceof ErrorPermanenteEvento || error instanceof ErrorTransitorioEvento) throw error;
      throw new ErrorTransitorioEvento('PROCESAMIENTO_CORREO_FALLIDO', { cause: error, codigo: 'PROCESAMIENTO_CORREO_FALLIDO' });
    }
  }
}
