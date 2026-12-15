import amqp from 'amqplib';

export class ErrorPublicacionResultado extends Error {
  constructor(codigo, { cause } = {}) { super(codigo, { cause }); this.name = 'ErrorPublicacionResultado'; this.codigo = codigo; }
}

export class PublicadorResultadosRabbitMQ {
  constructor({ url, exchange, logger = console, conectar = amqp.connect }) {
    Object.assign(this, { url, exchange, logger, conectar });
    this.connection = null;
    this.channel = null;
    this.pendientes = new Map();
  }

  async publicar({ id, routingKey, payload, correlationId }) {
    const channel = await this.#obtenerCanal();
    return new Promise((resolve, reject) => {
      this.pendientes.set(id, { reject });
      try {
        channel.publish(this.exchange, routingKey, Buffer.from(JSON.stringify(payload)), {
          persistent: true, mandatory: true, contentType: 'application/json', contentEncoding: 'utf-8',
          messageId: id, correlationId
        }, (error) => {
          this.pendientes.delete(id);
          if (error) {
            this.#invalidarCanal();
            reject(new ErrorPublicacionResultado('CONFIRMACION_FALLIDA', { cause: error }));
          } else resolve();
        });
      } catch (error) {
        this.pendientes.delete(id);
        this.#invalidarCanal();
        reject(new ErrorPublicacionResultado('BROKER_NO_DISPONIBLE', { cause: error }));
      }
    });
  }

  async #obtenerCanal() {
    if (this.channel) return this.channel;
    try {
      const connection = await this.conectar(this.url);
      const channel = await connection.createConfirmChannel();
      await channel.checkExchange(this.exchange);
      connection.on('error', () => {});
      connection.on('close', () => { if (this.connection === connection) this.#invalidarCanal(); });
      channel.on('error', () => {});
      channel.on('close', () => { if (this.channel === channel) this.#invalidarCanal(); });
      channel.on('return', (mensaje) => {
        const pendiente = this.pendientes.get(mensaje.properties.messageId);
        if (!pendiente) return;
        this.pendientes.delete(mensaje.properties.messageId);
        pendiente.reject(new ErrorPublicacionResultado('MENSAJE_NO_ENRUTABLE'));
      });
      this.connection = connection;
      this.channel = channel;
      this.logger.info('Publicador de resultados conectado', { exchange: this.exchange });
      return channel;
    } catch (error) {
      this.#invalidarCanal();
      throw new ErrorPublicacionResultado('BROKER_NO_DISPONIBLE', { cause: error });
    }
  }

  #invalidarCanal() {
    this.channel = null;
    this.connection = null;
    for (const { reject } of this.pendientes.values()) reject(new ErrorPublicacionResultado('CONEXION_CERRADA'));
    this.pendientes.clear();
  }

  async cerrar() {
    const channel = this.channel;
    const connection = this.connection;
    this.channel = null;
    this.connection = null;
    if (channel) await channel.close().catch(() => {});
    if (connection) await connection.close().catch(() => {});
  }
}
