import { createHash } from 'node:crypto';

export function uuidIdentidad(subject, namespace) {
  if (!subject || !namespace) throw new Error('IDENTIDAD_NO_CONFIGURADA');
  const ns = Buffer.from(namespace.replaceAll('-', ''), 'hex');
  if (ns.length !== 16) throw new Error('NAMESPACE_UUID_INVALIDO');
  const bytes = createHash('sha1').update(ns).update(subject).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

export function capacidadesDesdeClaims(payload, namespace = 'https://rentify.app') {
  const base = namespace.replace(/\/$/, '');
  const candidatas = [payload[`${base}/capabilities`], payload[`${base}/roles`], payload.permissions].flatMap((valor) => Array.isArray(valor) ? valor : []);
  return [...new Set(candidatas.map((x) => String(x).toUpperCase()).filter((x) => x === 'ARRENDADOR' || x === 'ARRENDATARIO'))].sort();
}

export function correoVerificadoDesdeClaims(payload, namespace = 'https://rentify.app') {
  const base = namespace.replace(/\/$/, '');
  if (payload[`${base}/email_verified`] !== true) return undefined;
  const correo = payload[`${base}/email`];
  if (typeof correo !== 'string') return undefined;
  const normalizado = correo.trim().toLowerCase();
  return normalizado.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado) ? normalizado : undefined;
}
