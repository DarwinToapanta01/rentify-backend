import amqp from 'amqplib';
import { ErrorPermanenteEvento } from '../../dominio/errores/ErroresProcesamiento.js';

const RETRY_HEADER = 'x-rentify-retry-count';

export class ConsumidorSolicitudesCorreo {
  constructor({
    url,
    queue,
    prefetch,
    maxRetries,
    reconnectMinMs,
    reconnectMaxMs,
    procesar,
    logger = console,
    conectar = amqp.connect,
    programar = setTimeout,
    aleatorio = Math.random
  }) {
    Object.assign(this, { url, queue, prefetch, maxRetries, reconnectMinMs, reconnectMaxMs, procesar, logger, conectar, programar, aleatorio });
    this.deteniendo = false;
    this.intentosConexion = 0;
    this.connection = null;
    this.channel = null;
    this.reconnectTimer = null;
    this.consumerTag = null;
    this.enProceso = new Set();
  }

  async iniciar() {
    this.deteniendo = false;
    await this.#conectar();
  }

  estaConectado() {
    return this.connection !== null && this.channel !== null;
  }

  async #conectar() {
    try {
      const connection = await this.conectar(this.url);
      if (this.deteniendo) {
        await connection.close();
        return;
      }
      const channel = await connection.createConfirmChannel();
      await channel.prefetch(this.prefetch);
      await channel.checkQueue(this.queue);
      connection.on('error', (error) => this.logger.error('Error de conexión AMQP', { message: error.message }));
      connection.on('close', () => this.#alCerrarConexion(connection));
      channel.on('error', (error) => this.logger.error('Error de canal AMQP', { message: error.message }));
      this.connection = connection;
      this.channel = channel;
      this.intentosConexion = 0;
      const consumo = await channel.consume(this.queue, (mensaje) => {
        const procesamiento = this.#recibir(mensaje, channel)
          .catch(() => this.logger.error('Falló el manejo de una entrega AMQP'))
          .finally(() => this.enProceso.delete(procesamiento));
        this.enProceso.add(procesamiento);
      }, { noAck: false });
      this.consumerTag = consumo.consumerTag;
      this.logger.info('Consumidor AMQP iniciado', { queue: this.queue, prefetch: this.prefetch });
    } catch (error) {
      this.logger.error('No fue posible conectar con RabbitMQ', { message: error.message });
      this.#programarReconexion();
    }
  }

  async #recibir(mensaje, channel) {
    if (!mensaje || this.deteniendo) return;
    try {
      let contenido;
      try {
        contenido = JSON.parse(mensaje.content.toString('utf8'));
      } catch (error) {
        throw new ErrorPermanenteEvento('El cuerpo del mensaje no es JSON válido', { cause: error });
      }
      await this.procesar(contenido);
      channel.ack(mensaje);
    } catch (error) {
      if (error instanceof ErrorPermanenteEvento) {
        this.logger.warn('Evento rechazado permanentemente', { reason: error.message });
        this.#nackSeguro(channel, mensaje, false);
        return;
      }
      await this.#manejarErrorTransitorio(mensaje, error, channel);
    }
  }

  async #manejarErrorTransitorio(mensaje, error, channel) {
    const intentos = Number(mensaje.properties.headers?.[RETRY_HEADER] ?? 0);
    if (intentos >= this.maxRetries) {
      this.logger.error('Evento agotó sus reintentos y será rechazado', { attempts: intentos, message: error.message });
      this.#nackSeguro(channel, mensaje, false);
      return;
    }

    try {
      channel.sendToQueue(this.queue, mensaje.content, {
        ...mensaje.properties,
        persistent: true,
        headers: { ...mensaje.properties.headers, [RETRY_HEADER]: intentos + 1 }
      });
      await channel.waitForConfirms();
      channel.ack(mensaje);
      this.logger.warn('Evento reprogramado tras un error transitorio', { attempt: intentos + 1 });
    } catch (publicacionError) {
      this.logger.error('Falló la reprogramación del evento', { message: publicacionError.message });
      this.#nackSeguro(channel, mensaje, true);
    }
  }

  #nackSeguro(channel, mensaje, requeue) {
    try {
      channel.nack(mensaje, false, requeue);
    } catch {
      // Un canal cerrado reencola automáticamente cualquier entrega sin ACK.
      this.logger.warn('No fue posible enviar NACK porque el canal AMQP ya estaba cerrado');
    }
  }

  #alCerrarConexion(connection) {
    if (this.connection !== connection) return;
    this.connection = null;
    this.channel = null;
    this.consumerTag = null;
    if (!this.deteniendo) this.#programarReconexion();
  }

  #programarReconexion() {
    if (this.deteniendo || this.reconnectTimer) return;
    const exponencial = Math.min(this.reconnectMaxMs, this.reconnectMinMs * (2 ** this.intentosConexion));
    const demora = Math.round(exponencial * (0.8 + this.aleatorio() * 0.4));
    this.intentosConexion += 1;
    this.logger.info('Reconexión AMQP programada', { delayMs: demora, attempt: this.intentosConexion });
    this.reconnectTimer = this.programar(() => {
      this.reconnectTimer = null;
      void this.#conectar();
    }, demora);
  }

  async detener() {
    this.deteniendo = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const channel = this.channel;
    const connection = this.connection;
    const consumerTag = this.consumerTag;
    this.channel = null;
    this.connection = null;
    this.consumerTag = null;
    if (channel && consumerTag) await channel.cancel(consumerTag).catch(() => {});
    await Promise.allSettled([...this.enProceso]);
    if (channel) await channel.close().catch(() => {});
    if (connection) await connection.close().catch(() => {});
  }
}
