import { invitationEmailRequestedV1Schema } from '@rentify/event-contracts';
import { ErrorPermanenteEvento, ErrorTransitorioEvento } from '../../dominio/errores/ErroresProcesamiento.js';

export class ProcesarSolicitudCorreo {
  constructor({ registroProcesados, logger = console }) {
    this.registroProcesados = registroProcesados;
    this.logger = logger;
  }

  async ejecutar(contenido) {
    const resultado = invitationEmailRequestedV1Schema.safeParse(contenido);
    if (!resultado.success) {
      throw new ErrorPermanenteEvento('El evento no cumple el contrato email-requested v1');
    }

    const evento = resultado.data;
    if (this.registroProcesados.contiene(evento.deliveryId)) {
      this.logger.info('Evento duplicado omitido', this.#metadatos(evento));
      return { estado: 'duplicado', deliveryId: evento.deliveryId };
    }

    try {
      // Modo demostración: no descifra credenciales, no usa SMTP y no publica resultados.
      this.logger.info('Solicitud de correo validada en modo demostración', this.#metadatos(evento));
      this.registroProcesados.agregar(evento.deliveryId);
      return { estado: 'procesado', deliveryId: evento.deliveryId };
    } catch (error) {
      if (error instanceof ErrorPermanenteEvento) throw error;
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
