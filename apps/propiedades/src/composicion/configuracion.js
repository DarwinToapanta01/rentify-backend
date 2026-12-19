function entero(nombre, valor, { minimo, maximo }) {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < minimo || numero > maximo) throw new Error(`${nombre} inválido`);
  return numero;
}

export function cargarConfiguracion(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const secret = env.INTERNAL_IDENTITY_SECRET ?? (production ? undefined : 'rentify_internal_dev_only_change_before_production');
  if (!secret || secret.length < 32) throw new Error('INTERNAL_IDENTITY_SECRET debe tener al menos 32 caracteres');
  if (!env.DATABASE_URL && production) throw new Error('DATABASE_URL es obligatoria en producción');
  return Object.freeze({
    serviceName: 'rentify-propiedades', version: '0.1.0',
    port: entero('PORT', env.PORT ?? 3002, { minimo: 0, maximo: 65535 }),
    contractServiceSecret: env.CONTRACT_SERVICE_SECRET,
    identity: { secret, maxAgeMs: entero('INTERNAL_IDENTITY_MAX_AGE_MS', env.INTERNAL_IDENTITY_MAX_AGE_MS ?? 60_000,
      { minimo: 1000, maximo: 300_000 }) }
  });
}
