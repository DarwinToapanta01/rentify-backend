function entero(nombre, valor, { minimo = 0, maximo = Number.MAX_SAFE_INTEGER } = {}) {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < minimo || numero > maximo) throw new Error(`${nombre} debe ser un entero entre ${minimo} y ${maximo}`);
  return numero;
}
function booleano(nombre, valor) {
  if (valor === true || valor === 'true') return true;
  if (valor === false || valor === 'false' || valor === undefined) return false;
  throw new Error(`${nombre} debe ser true o false`);
}

export function cargarConfiguracionPublicadorResultados(env = process.env) {
  const url = env.AMQP_URL ?? `amqp://${encodeURIComponent(env.AMQP_USER ?? 'rentify')}:${encodeURIComponent(env.AMQP_PASSWORD ?? 'rentify_dev_only')}@${env.AMQP_HOST ?? 'localhost'}:${entero('AMQP_PORT', env.AMQP_PORT ?? 5672, { minimo: 1, maximo: 65535 })}/${encodeURIComponent(env.AMQP_VHOST ?? 'rentify')}`;
  return Object.freeze({
    enabled: booleano('NOTIFICATIONS_RESULTS_PUBLISHER_ENABLED', env.NOTIFICATIONS_RESULTS_PUBLISHER_ENABLED),
    url,
    exchange: env.NOTIFICATIONS_RESULTS_EXCHANGE ?? 'rentify.events',
    tamanoLote: entero('NOTIFICATIONS_RESULTS_BATCH_SIZE', env.NOTIFICATIONS_RESULTS_BATCH_SIZE ?? 25, { minimo: 1, maximo: 500 }),
    intervaloMs: entero('NOTIFICATIONS_RESULTS_POLL_INTERVAL_MS', env.NOTIFICATIONS_RESULTS_POLL_INTERVAL_MS ?? 1000, { minimo: 50 }),
    vencimientoReclamoSegundos: entero('NOTIFICATIONS_RESULTS_CLAIM_TIMEOUT_SECONDS', env.NOTIFICATIONS_RESULTS_CLAIM_TIMEOUT_SECONDS ?? 60, { minimo: 5 }),
    maxIntentos: entero('NOTIFICATIONS_RESULTS_MAX_ATTEMPTS', env.NOTIFICATIONS_RESULTS_MAX_ATTEMPTS ?? 20, { minimo: 1, maximo: 100 }),
    backoffBaseMs: entero('NOTIFICATIONS_RESULTS_BACKOFF_BASE_MS', env.NOTIFICATIONS_RESULTS_BACKOFF_BASE_MS ?? 1000, { minimo: 100 }),
    backoffMaxMs: entero('NOTIFICATIONS_RESULTS_BACKOFF_MAX_MS', env.NOTIFICATIONS_RESULTS_BACKOFF_MAX_MS ?? 300000, { minimo: 1000 })
  });
}
