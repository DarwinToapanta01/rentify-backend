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
      connection.on('close', () => this.#alCerrarConexion());
      channel.on('error', (error) => this.logger.error('Error de canal AMQP', { message: error.message }));
      this.connection = connection;
      this.channel = channel;
      this.intentosConexion = 0;
      await channel.consume(this.queue, (mensaje) => this.#recibir(mensaje), { noAck: false });
      this.logger.info('Consumidor AMQP iniciado', { queue: this.queue, prefetch: this.prefetch });
    } catch (error) {
      this.logger.error('No fue posible conectar con RabbitMQ', { message: error.message });
      this.#programarReconexion();
    }
  }

  async #recibir(mensaje) {
    if (!mensaje || this.deteniendo) return;
    try {
      let contenido;
      try {
        contenido = JSON.parse(mensaje.content.toString('utf8'));
      } catch (error) {
        throw new ErrorPermanenteEvento('El cuerpo del mensaje no es JSON válido', { cause: error });
      }
      await this.procesar(contenido);
      this.channel.ack(mensaje);
    } catch (error) {
      if (error instanceof ErrorPermanenteEvento) {
        this.logger.warn('Evento rechazado permanentemente', { reason: error.message });
        this.channel.nack(mensaje, false, false);
        return;
      }
      await this.#manejarErrorTransitorio(mensaje, error);
    }
  }

  async #manejarErrorTransitorio(mensaje, error) {
    const intentos = Number(mensaje.properties.headers?.[RETRY_HEADER] ?? 0);
    if (intentos >= this.maxRetries) {
      this.logger.error('Evento agotó sus reintentos y será rechazado', { attempts: intentos, message: error.message });
      this.channel.nack(mensaje, false, false);
      return;
    }

    try {
      this.channel.sendToQueue(this.queue, mensaje.content, {
        ...mensaje.properties,
        persistent: true,
        headers: { ...mensaje.properties.headers, [RETRY_HEADER]: intentos + 1 }
      });
      await this.channel.waitForConfirms();
      this.channel.ack(mensaje);
      this.logger.warn('Evento reprogramado tras un error transitorio', { attempt: intentos + 1 });
    } catch (publicacionError) {
      this.logger.error('Falló la reprogramación del evento', { message: publicacionError.message });
      this.channel.nack(mensaje, false, true);
    }
  }

  #alCerrarConexion() {
    this.connection = null;
    this.channel = null;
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
    this.channel = null;
    this.connection = null;
    if (channel) await channel.close().catch(() => {});
    if (connection) await connection.close().catch(() => {});
  }
}
