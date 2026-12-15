import { createHmac, timingSafeEqual } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CAPACIDADES = new Set(['ARRENDADOR', 'ARRENDATARIO']);

function normalizarCapacidades(capacidades) {
  const valores = [...new Set(capacidades.map((valor) => String(valor).trim()).filter(Boolean))].sort();
  if (!valores.length || valores.some((valor) => !CAPACIDADES.has(valor))) throw new Error('CONTEXTO_CAPACIDADES_INVALIDAS');
  return valores;
}

function contenidoFirma({ method, path, userId, capabilities, timestamp }) {
  return [String(method).toUpperCase(), path, userId, normalizarCapacidades(capabilities).join(','), String(timestamp)].join('\n');
}

export function crearFirmaContexto({ secret, ...contexto }) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('SECRETO_INTERNO_INVALIDO');
  return createHmac('sha256', secret).update(contenidoFirma(contexto)).digest('hex');
}

export function crearCabecerasContexto({ secret, method, path, userId, capabilities, timestamp = Date.now() }) {
  const capacidades = normalizarCapacidades(capabilities);
  return {
    'x-rentify-user-id': userId,
    'x-rentify-capabilities': capacidades.join(','),
    'x-rentify-context-timestamp': String(timestamp),
    'x-rentify-context-signature': crearFirmaContexto({ secret, method, path, userId, capabilities: capacidades, timestamp })
  };
}

export function crearMiddlewareContextoInterno({ secret, maxAgeMs = 60_000, reloj = () => Date.now() }) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('SECRETO_INTERNO_INVALIDO');
  return (req, res, next) => {
    try {
      const userId = req.get('x-rentify-user-id');
      const capabilities = String(req.get('x-rentify-capabilities') ?? '').split(',');
      const timestampTexto = req.get('x-rentify-context-timestamp');
      const signature = req.get('x-rentify-context-signature');
      const timestamp = Number(timestampTexto);
      if (!UUID.test(userId ?? '') || !Number.isSafeInteger(timestamp) || Math.abs(reloj() - timestamp) > maxAgeMs ||
          !/^[0-9a-f]{64}$/i.test(signature ?? '')) throw new Error('CONTEXTO_INTERNO_INVALIDO');
      const capacidades = normalizarCapacidades(capabilities);
      const esperada = crearFirmaContexto({ secret, method: req.method, path: req.originalUrl,
        userId, capabilities: capacidades, timestamp });
      if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(esperada, 'hex'))) throw new Error('FIRMA_INTERNA_INVALIDA');
      req.usuario = { id: userId, capacidades };
      next();
    } catch {
      res.status(401).json({ exito: false, codigo: 'CONTEXTO_INTERNO_INVALIDO', mensaje: 'Contexto de identidad ausente o inválido.' });
    }
  };
}
