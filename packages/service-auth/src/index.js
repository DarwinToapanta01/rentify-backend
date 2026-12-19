import { createHmac, timingSafeEqual } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CAPACIDADES = new Set(['ARRENDADOR', 'ARRENDATARIO', 'ONBOARDING']);

function normalizarCapacidades(capacidades) {
  const valores = [...new Set(capacidades.map((valor) => String(valor).trim()).filter(Boolean))].sort();
  if (!valores.length || valores.some((valor) => !CAPACIDADES.has(valor))) throw new Error('CONTEXTO_CAPACIDADES_INVALIDAS');
  return valores;
}

function normalizarCorreo(correo) {
  if (correo === undefined) return undefined;
  const valor = String(correo).trim().toLowerCase();
  if (!valor || valor.length > 254 || /[\r\n]/.test(valor) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) throw new Error('CORREO_VERIFICADO_INVALIDO');
  return valor;
}

function contenidoFirma({ method, path, userId, capabilities, timestamp, externalSubject, nonce, verifiedEmail }) {
  if (capabilities.includes('ONBOARDING') && (capabilities.length !== 1 || String(method).toUpperCase() !== 'POST' || path !== '/api/v1/usuarios/onboarding')) throw new Error('CONTEXTO_CAPACIDADES_INVALIDAS');
  const campos = [String(method).toUpperCase(), path, userId, normalizarCapacidades(capabilities).join(','), String(timestamp)];
  if (externalSubject !== undefined) campos.push(String(externalSubject));
  if (nonce !== undefined) campos.push(String(nonce));
  if (verifiedEmail !== undefined) campos.push(normalizarCorreo(verifiedEmail));
  return campos.join('\n');
}

export function crearFirmaContexto({ secret, ...contexto }) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('SECRETO_INTERNO_INVALIDO');
  return createHmac('sha256', secret).update(contenidoFirma(contexto)).digest('hex');
}

export function crearCabecerasContexto({ secret, method, path, userId, capabilities, timestamp = Date.now(), externalSubject, nonce, verifiedEmail }) {
  const capacidades = normalizarCapacidades(capabilities);
  const correo = normalizarCorreo(verifiedEmail);
  return {
    'x-rentify-user-id': userId,
    'x-rentify-capabilities': capacidades.join(','),
    'x-rentify-context-timestamp': String(timestamp),
    ...(externalSubject === undefined ? {} : { 'x-rentify-external-subject': externalSubject }),
    ...(nonce === undefined ? {} : { 'x-rentify-context-nonce': nonce }),
    ...(correo === undefined ? {} : { 'x-rentify-verified-email': correo }),
    'x-rentify-context-signature': crearFirmaContexto({ secret, method, path, userId, capabilities: capacidades, timestamp, externalSubject, nonce, verifiedEmail: correo })
  };
}

export function crearMiddlewareContextoInterno({ secret, maxAgeMs = 60_000, reloj = () => Date.now() }) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('SECRETO_INTERNO_INVALIDO');
  const nonces = new Map();
  return (req, res, next) => {
    try {
      const userId = req.get('x-rentify-user-id');
      const capabilities = String(req.get('x-rentify-capabilities') ?? '').split(',');
      const timestampTexto = req.get('x-rentify-context-timestamp');
      const signature = req.get('x-rentify-context-signature');
      const externalSubject = req.get('x-rentify-external-subject');
      const nonce = req.get('x-rentify-context-nonce');
      const verifiedEmail = req.get('x-rentify-verified-email');
      const timestamp = Number(timestampTexto);
      if (!UUID.test(userId ?? '') || !Number.isSafeInteger(timestamp) || Math.abs(reloj() - timestamp) > maxAgeMs ||
          !/^[0-9a-f]{64}$/i.test(signature ?? '') || (externalSubject !== undefined && (!externalSubject || externalSubject.length > 255 || /[\r\n]/.test(externalSubject))) ||
          (nonce !== undefined && !/^[0-9a-f-]{36}$/i.test(nonce))) throw new Error('CONTEXTO_INTERNO_INVALIDO');
      const capacidades = normalizarCapacidades(capabilities);
      const correoVerificado = normalizarCorreo(verifiedEmail);
      const esperada = crearFirmaContexto({ secret, method: req.method, path: req.originalUrl,
        userId, capabilities: capacidades, timestamp, externalSubject, nonce, verifiedEmail: correoVerificado });
      if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(esperada, 'hex'))) throw new Error('FIRMA_INTERNA_INVALIDA');
      if (nonce !== undefined) {
        for (const [valor, vence] of nonces) if (vence < reloj()) nonces.delete(valor);
        if (nonces.has(nonce)) throw new Error('CONTEXTO_REPETIDO');
        nonces.set(nonce, reloj() + maxAgeMs);
      }
      req.usuario = { id: userId, capacidades, ...(externalSubject === undefined ? {} : { identidadExterna: externalSubject }),
        ...(correoVerificado === undefined ? {} : { correoVerificado }) };
      next();
    } catch {
      res.status(401).json({ exito: false, codigo: 'CONTEXTO_INTERNO_INVALIDO', mensaje: 'Contexto de identidad ausente o inválido.' });
    }
  };
}

// Separate credential, scoped to reads from Arrendamientos. Never issued by the gateway.
export function crearCabecerasServicio({ secret, path, timestamp = Date.now(), nonce }) {
  if (!secret || secret.length < 32 || !UUID.test(nonce)) throw new Error('SECRETO_SERVICIO_INVALIDO');
  const contenido = ['arrendamientos', 'GET', path, String(timestamp), nonce].join('\n');
  return {
    'x-rentify-service': 'arrendamientos',
    'x-rentify-service-timestamp': String(timestamp),
    'x-rentify-service-nonce': nonce,
    'x-rentify-service-signature': createHmac('sha256', secret).update(contenido).digest('hex')
  };
}

export function crearMiddlewareServicio({ secret, reloj = Date.now, maxAgeMs = 60000 }) {
  const nonces = new Map();
  return (req, res, next) => {
    try {
      const timestamp = Number(req.get('x-rentify-service-timestamp'));
      const nonce = req.get('x-rentify-service-nonce');
      const firma = req.get('x-rentify-service-signature');
      const ahora = reloj();
      if (req.method !== 'GET' || req.get('x-rentify-service') !== 'arrendamientos' || !Number.isSafeInteger(timestamp) || Math.abs(ahora - timestamp) > maxAgeMs || !/^[0-9a-f]{64}$/.test(firma ?? '')) throw new Error();
      const esperada = crearCabecerasServicio({ secret, path: req.originalUrl, timestamp, nonce })['x-rentify-service-signature'];
      if (!timingSafeEqual(Buffer.from(firma, 'hex'), Buffer.from(esperada, 'hex'))) throw new Error();
      for (const [valor, vence] of nonces) if (vence < ahora) nonces.delete(valor);
      if (nonces.has(nonce)) throw new Error();
      nonces.set(nonce, timestamp + maxAgeMs);
    } catch {
      return res.status(401).json({ exito: false, codigo: 'SERVICIO_NO_AUTORIZADO' });
    }
    next();
  };
}
