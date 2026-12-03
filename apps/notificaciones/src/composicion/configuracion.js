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
function jsonObjeto(nombre, valor) {
  try {
    const objeto = JSON.parse(valor ?? '{}');
    if (!objeto || typeof objeto !== 'object' || Array.isArray(objeto)) throw new Error();
    return objeto;
  } catch { throw new Error(`${nombre} debe ser un objeto JSON`); }
}
function lista(valor) { return (valor ?? '').split(',').map((item) => item.trim()).filter(Boolean); }

export function cargarConfiguracion(env = process.env) {
  const modo = env.NOTIFICATIONS_EMAIL_MODE ?? 'demo';
  if (!['demo', 'smtp-prepared', 'smtp-enabled'].includes(modo)) throw new Error('NOTIFICATIONS_EMAIL_MODE no es válido');
  const realEnabled = booleano('NOTIFICATIONS_SMTP_REAL_ENABLED', env.NOTIFICATIONS_SMTP_REAL_ENABLED);
  if (modo === 'smtp-enabled' && !realEnabled) throw new Error('SMTP real requiere NOTIFICATIONS_SMTP_REAL_ENABLED=true');
  const frontendUrl = env.NOTIFICATIONS_FRONTEND_URL ?? 'http://localhost:5173';
  const origenesPermitidos = lista(env.NOTIFICATIONS_FRONTEND_ALLOWED_ORIGINS ?? frontendUrl);
  const amqpUrl = env.AMQP_URL ?? `amqp://${encodeURIComponent(env.AMQP_USER ?? 'rentify')}:${encodeURIComponent(env.AMQP_PASSWORD ?? 'rentify_dev_only')}@${env.AMQP_HOST ?? 'localhost'}:${entero('AMQP_PORT', env.AMQP_PORT ?? 5672, { minimo: 1, maximo: 65535 })}/${encodeURIComponent(env.AMQP_VHOST ?? 'rentify')}`;
  const config = {
    serviceName: env.SERVICE_NAME ?? 'rentify-notificaciones', version: '0.1.0',
    port: entero('PORT', env.PORT ?? 3001, { minimo: 0, maximo: 65535 }),
    inbox: { duracionReclamoMs: entero('INBOX_CLAIM_TIMEOUT_MS', env.INBOX_CLAIM_TIMEOUT_MS ?? 30000, { minimo: 1000, maximo: 300000 }) },
    correo: {
      modo, realEnabled, frontendUrl, origenesPermitidos,
      remitente: env.NOTIFICATIONS_EMAIL_FROM ?? 'Rentify <no-reply@rentify.local>',
      clavesJwe: jsonObjeto('NOTIFICATIONS_JWE_KEYRING_JSON', env.NOTIFICATIONS_JWE_KEYRING_JSON),
      maxIntentos: entero('NOTIFICATIONS_SMTP_MAX_ATTEMPTS', env.NOTIFICATIONS_SMTP_MAX_ATTEMPTS ?? 3, { minimo: 1, maximo: 10 }),
      ambiguedadDespuesMs: entero('NOTIFICATIONS_SMTP_AMBIGUITY_MS', env.NOTIFICATIONS_SMTP_AMBIGUITY_MS ?? 60000, { minimo: 1000, maximo: 3600000 }),
      smtp: {
        host: env.NOTIFICATIONS_SMTP_HOST, port: entero('NOTIFICATIONS_SMTP_PORT', env.NOTIFICATIONS_SMTP_PORT ?? 587, { minimo: 1, maximo: 65535 }),
        secure: booleano('NOTIFICATIONS_SMTP_SECURE', env.NOTIFICATIONS_SMTP_SECURE), user: env.NOTIFICATIONS_SMTP_USER,
        password: env.NOTIFICATIONS_SMTP_PASSWORD,
        connectionTimeoutMs: entero('NOTIFICATIONS_SMTP_CONNECTION_TIMEOUT_MS', env.NOTIFICATIONS_SMTP_CONNECTION_TIMEOUT_MS ?? 10000, { minimo: 100 }),
        greetingTimeoutMs: entero('NOTIFICATIONS_SMTP_GREETING_TIMEOUT_MS', env.NOTIFICATIONS_SMTP_GREETING_TIMEOUT_MS ?? 10000, { minimo: 100 }),
        socketTimeoutMs: entero('NOTIFICATIONS_SMTP_SOCKET_TIMEOUT_MS', env.NOTIFICATIONS_SMTP_SOCKET_TIMEOUT_MS ?? 20000, { minimo: 100 })
      }
    },
    amqp: { url: amqpUrl, queue: env.AMQP_QUEUE ?? 'notifications.email-requested.q',
      prefetch: entero('AMQP_PREFETCH', env.AMQP_PREFETCH ?? 10, { minimo: 1, maximo: 1000 }),
      maxRetries: entero('AMQP_MAX_RETRIES', env.AMQP_MAX_RETRIES ?? 3, { minimo: 0, maximo: 20 }),
      reconnectMinMs: entero('AMQP_RECONNECT_MIN_MS', env.AMQP_RECONNECT_MIN_MS ?? 1000, { minimo: 10 }),
      reconnectMaxMs: entero('AMQP_RECONNECT_MAX_MS', env.AMQP_RECONNECT_MAX_MS ?? 30000, { minimo: 10 }) }
  };
  if (modo !== 'demo' && !Object.keys(config.correo.clavesJwe).length) throw new Error('El modo SMTP requiere NOTIFICATIONS_JWE_KEYRING_JSON');
  if (modo === 'smtp-enabled' && !config.correo.smtp.host) throw new Error('El modo SMTP real requiere NOTIFICATIONS_SMTP_HOST');
  return Object.freeze(config);
}
