function entero(nombre, valor, { minimo = 0, maximo = Number.MAX_SAFE_INTEGER } = {}) {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < minimo || numero > maximo) {
    throw new Error(`${nombre} debe ser un entero entre ${minimo} y ${maximo}`);
  }
  return numero;
}

export function cargarConfiguracion(env = process.env) {
  const amqpUrl = env.AMQP_URL ?? `amqp://${encodeURIComponent(env.AMQP_USER ?? 'rentify')}:${encodeURIComponent(env.AMQP_PASSWORD ?? 'rentify_dev_only')}@${env.AMQP_HOST ?? 'localhost'}:${entero('AMQP_PORT', env.AMQP_PORT ?? 5672, { minimo: 1, maximo: 65535 })}/${encodeURIComponent(env.AMQP_VHOST ?? 'rentify')}`;
  return Object.freeze({
    serviceName: env.SERVICE_NAME ?? 'rentify-notificaciones',
    version: '0.1.0',
    port: entero('PORT', env.PORT ?? 3001, { minimo: 0, maximo: 65535 }),
    inbox: {
      duracionReclamoMs: entero('INBOX_CLAIM_TIMEOUT_MS', env.INBOX_CLAIM_TIMEOUT_MS ?? 30000, { minimo: 1000, maximo: 300000 })
    },
    amqp: {
      url: amqpUrl,
      queue: env.AMQP_QUEUE ?? 'notifications.email-requested.q',
      prefetch: entero('AMQP_PREFETCH', env.AMQP_PREFETCH ?? 10, { minimo: 1, maximo: 1000 }),
      maxRetries: entero('AMQP_MAX_RETRIES', env.AMQP_MAX_RETRIES ?? 3, { minimo: 0, maximo: 20 }),
      reconnectMinMs: entero('AMQP_RECONNECT_MIN_MS', env.AMQP_RECONNECT_MIN_MS ?? 1000, { minimo: 10 }),
      reconnectMaxMs: entero('AMQP_RECONNECT_MAX_MS', env.AMQP_RECONNECT_MAX_MS ?? 30000, { minimo: 10 })
    }
  });
}
