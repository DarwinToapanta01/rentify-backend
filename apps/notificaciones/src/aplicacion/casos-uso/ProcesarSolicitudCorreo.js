import { randomUUID } from 'node:crypto';
import { invitationEmailRequestedV1Schema } from '@rentify/event-contracts';
import { ErrorPermanenteEvento, ErrorTransitorioEvento } from '../../dominio/errores/ErroresProcesamiento.js';

export class ProcesarSolicitudCorreo {
  constructor({
    inbox,
    duracionReclamoMs,
    logger = console,
    reloj = () => new Date(),
    generarId = randomUUID,
    esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  }) {
    Object.assign(this, { inbox, duracionReclamoMs, logger, reloj, generarId, esperar });
  }

  async ejecutar(contenido) {
    const resultado = invitationEmailRequestedV1Schema.safeParse(contenido);
    if (!resultado.success) {
      throw new ErrorPermanenteEvento('El evento no cumple el contrato email-requested v1');
    }

    const evento = resultado.data;
    const reclamacionId = this.generarId();
    let reclamacion;
    do {
      const ahora = this.reloj();
      try {
        reclamacion = await this.inbox.reclamar(evento, {
          reclamacionId,
          ahora,
          reclamadoHasta: new Date(ahora.getTime() + this.duracionReclamoMs)
        });
      } catch (error) {
        throw new ErrorTransitorioEvento('No fue posible persistir o reclamar el evento', { cause: error });
      }

      if (reclamacion.estado === 'duplicado') {
        this.logger.info('Evento ya procesado omitido', this.#metadatos(evento));
        return { estado: 'duplicado', deliveryId: evento.deliveryId };
      }
      if (reclamacion.estado === 'ocupado') {
        const demora = Math.max(10, Math.min(
          this.duracionReclamoMs,
          reclamacion.reclamadoHasta.getTime() - this.reloj().getTime() + 1
        ));
        await this.esperar(demora);
      }
    } while (reclamacion.estado === 'ocupado');

    try {
      // Modo demostración: no descifra credenciales, no usa SMTP y no publica resultados.
      this.logger.info('Solicitud de correo validada en modo demostración', this.#metadatos(evento));
      await this.inbox.marcarProcesado(evento.eventId, reclamacionId, this.reloj());
      return { estado: 'procesado', deliveryId: evento.deliveryId };
    } catch (error) {
      try {
        await this.inbox.marcarFallido(evento.eventId, reclamacionId, 'PROCESAMIENTO_DEMOSTRACION_FALLIDO');
      } catch {
        // Una entrega posterior reconciliará si la confirmación de base de datos fue ambigua.
      }
      throw new ErrorTransitorioEvento('No fue posible completar el procesamiento de demostración', { cause: error });
    }
  }

  #metadatos(evento) {
    return {
      eventId: evento.eventId,
      deliveryId: evento.deliveryId,
      eventName: evento.eventName,
      schemaVersion: evento.schemaVersion,
      producer: evento.producer,
      occurredAt: evento.occurredAt
    };
  }
}
