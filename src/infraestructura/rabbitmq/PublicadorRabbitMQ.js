import amqp from 'amqplib';

export class ErrorPublicacionRabbitMQ extends Error {
  constructor(codigo, { cause } = {}) {
    super(codigo, { cause });
    this.name = 'ErrorPublicacionRabbitMQ';
    this.codigo = codigo;
  }
}

export class PublicadorRabbitMQ {
  constructor({ url, exchange, logger = console, conectar = amqp.connect }) {
    this.url = url;
    this.exchange = exchange;
    this.logger = logger;
    this.conectar = conectar;
    this.connection = null;
    this.channel = null;
    this.pendientes = new Map();
  }

  async publicar({ id, routingKey, payload, correlationId }) {
    const channel = await this.#obtenerCanal();
    return new Promise((resolve, reject) => {
      this.pendientes.set(id, { reject });
      try {
        channel.publish(
          this.exchange,
          routingKey,
          Buffer.from(JSON.stringify(payload)),
          {
            persistent: true,
            mandatory: true,
            contentType: 'application/json',
            contentEncoding: 'utf-8',
            messageId: id,
            correlationId
          },
          (error) => {
            this.pendientes.delete(id);
            if (error) {
              this.#invalidarCanal();
              reject(new ErrorPublicacionRabbitMQ('CONFIRMACION_FALLIDA', { cause: error }));
            } else {
              resolve();
            }
          }
        );
      } catch (error) {
        this.pendientes.delete(id);
        this.#invalidarCanal();
        reject(new ErrorPublicacionRabbitMQ('BROKER_NO_DISPONIBLE', { cause: error }));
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
      connection.on('close', () => {
        if (this.connection === connection) this.#invalidarCanal();
      });
      channel.on('error', () => {});
      channel.on('close', () => {
        if (this.channel === channel) this.#invalidarCanal();
      });
      channel.on('return', (mensaje) => {
        const id = mensaje.properties.messageId;
        const pendiente = this.pendientes.get(id);
        if (!pendiente) return;
        this.pendientes.delete(id);
        pendiente.reject(new ErrorPublicacionRabbitMQ('MENSAJE_NO_ENRUTABLE'));
      });
      this.connection = connection;
      this.channel = channel;
      this.logger.info('Canal publicador AMQP conectado', { exchange: this.exchange });
      return channel;
    } catch (error) {
      this.#invalidarCanal();
      throw new ErrorPublicacionRabbitMQ('BROKER_NO_DISPONIBLE', { cause: error });
    }
  }

  #invalidarCanal() {
    this.channel = null;
    this.connection = null;
    for (const { reject } of this.pendientes.values()) {
      reject(new ErrorPublicacionRabbitMQ('CONEXION_CERRADA'));
    }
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
