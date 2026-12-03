function entero(nombre, valor, { minimo = 0, maximo = Number.MAX_SAFE_INTEGER } = {}) {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < minimo || numero > maximo) {
    throw new Error(`${nombre} debe ser un entero entre ${minimo} y ${maximo}`);
  }
  return numero;
}

export function cargarConfiguracionOutbox(env = process.env) {
  const amqpUrl = env.AMQP_URL ?? `amqp://${encodeURIComponent(env.AMQP_USER ?? 'rentify')}:${encodeURIComponent(env.AMQP_PASSWORD ?? 'rentify_dev_only')}@${env.AMQP_HOST ?? 'localhost'}:${entero('AMQP_PORT', env.AMQP_PORT ?? 5672, { minimo: 1, maximo: 65535 })}/${encodeURIComponent(env.AMQP_VHOST ?? 'rentify')}`;
  return Object.freeze({
    amqpUrl,
    exchange: env.OUTBOX_EXCHANGE ?? 'rentify.events',
    tamanoLote: entero('OUTBOX_BATCH_SIZE', env.OUTBOX_BATCH_SIZE ?? 25, { minimo: 1, maximo: 500 }),
    intervaloMs: entero('OUTBOX_POLL_INTERVAL_MS', env.OUTBOX_POLL_INTERVAL_MS ?? 1000, { minimo: 50 }),
    vencimientoReclamoSegundos: entero('OUTBOX_CLAIM_TIMEOUT_SECONDS', env.OUTBOX_CLAIM_TIMEOUT_SECONDS ?? 60, { minimo: 5 }),
    maxIntentos: entero('OUTBOX_MAX_ATTEMPTS', env.OUTBOX_MAX_ATTEMPTS ?? 20, { minimo: 1, maximo: 100 }),
    backoffBaseMs: entero('OUTBOX_BACKOFF_BASE_MS', env.OUTBOX_BACKOFF_BASE_MS ?? 1000, { minimo: 100 }),
    backoffMaxMs: entero('OUTBOX_BACKOFF_MAX_MS', env.OUTBOX_BACKOFF_MAX_MS ?? 300000, { minimo: 1000 })
  });
}
