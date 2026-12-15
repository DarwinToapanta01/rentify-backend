import { randomUUID } from 'node:crypto';
import { ErrorPermanenteEvento, ErrorTransitorioEvento } from '../../dominio/errores/ErroresProcesamiento.js';

export class ProcesarCorreoInvitacion {
  constructor({ modo = 'demo', descifrador, constructorMensaje, transporte, registro, eventosResultado,
    maxIntentos = 3, ambiguedadDespuesMs = 60000, reloj = () => new Date(), generarId = randomUUID,
    logger = console } = {}) {
    Object.assign(this, { modo, descifrador, constructorMensaje, transporte, registro, eventosResultado,
      maxIntentos, ambiguedadDespuesMs, reloj, generarId, logger });
  }
  async ejecutar(evento) {
    if (this.modo === 'demo') {
      this.logger.info('Solicitud validada en modo demostración', { eventId: evento.eventId, deliveryId: evento.deliveryId });
      return { estado: 'demostracion', deliveryId: evento.deliveryId };
    }
    const ahora = this.reloj();
    const token = await this.descifrador.descifrar(evento.data.encryptedCredential);
    const mensaje = this.constructorMensaje.construir({ evento, token, ahora });
    const preparada = await this.registro.preparar(evento, ahora);
    if (this.modo === 'smtp-prepared') return { estado: preparada.estado.toLowerCase(), deliveryId: evento.deliveryId };

    const intentoId = this.generarId();
    const entrega = await this.registro.iniciarIntento(evento.eventId, { intentoId, fecha: ahora,
      maxIntentos: this.maxIntentos, ambiguedadDespuesMs: this.ambiguedadDespuesMs });
    if (entrega.estado === 'ENTREGADO') return { estado: 'entregado', deliveryId: evento.deliveryId };
    if (entrega.estado === 'AMBIGUO') return { estado: 'ambiguo', deliveryId: evento.deliveryId };
    if (entrega.estado === 'OCUPADO') throw new ErrorTransitorioEvento('ENTREGA_EN_CURSO', { codigo: 'ENTREGA_EN_CURSO' });
    if (entrega.estado === 'FALLIDO') return { estado: 'fallido', deliveryId: evento.deliveryId };
    try {
      const respuesta = await this.transporte.enviar(mensaje);
      const fecha = this.reloj();
      const eventoResultado = this.eventosResultado.entregado({ solicitud: evento,
        entrega: { ...entrega, estado: 'ENTREGADO', entregadoEn: fecha, providerMessageId: respuesta.providerMessageId }, fecha });
      await this.registro.marcarEntregado(evento.eventId, {
        intentoId, fecha, providerMessageId: respuesta.providerMessageId, eventoResultado
      });
      return { estado: 'entregado', deliveryId: evento.deliveryId, eventoResultado };
    } catch (error) {
      if (!(error instanceof ErrorPermanenteEvento) && !(error instanceof ErrorTransitorioEvento)) {
        throw new ErrorTransitorioEvento('RESULTADO_ENTREGA_NO_PERSISTIDO', { cause: error, codigo: 'RESULTADO_ENTREGA_NO_PERSISTIDO' });
      }
      const retryable = error instanceof ErrorTransitorioEvento && entrega.intentos < this.maxIntentos;
      const fecha = this.reloj();
      const eventoResultado = retryable ? undefined : this.eventosResultado.fallido({ solicitud: evento,
        entrega: { ...entrega, estado: 'FALLIDO', retryable, ultimoError: error.codigo }, fecha });
      await this.registro.marcarFallido(evento.eventId, {
        intentoId, fecha, retryable, codigoError: error.codigo, eventoResultado
      });
      if (retryable) throw error;
      return { estado: 'fallido', deliveryId: evento.deliveryId, eventoResultado };
    }
  }
}
