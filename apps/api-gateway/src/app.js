import express from 'express';
import helmet from 'helmet';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { randomUUID } from 'node:crypto';
import { capacidadesDesdeClaims, correoVerificadoDesdeClaims, uuidIdentidad } from './identidad.js';

const bearer = (req) => /^Bearer\s+([^\s]+)$/i.exec(req.get('authorization') ?? '')?.[1];

export function crearApp({ verificador, fetchImpl = fetch, config }) {
  const app = express(); app.disable('x-powered-by'); app.use(helmet()); app.use(express.raw({ type: '*/*', limit: '1mb' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'api-gateway' }));
  app.use('/api/v1', async (req, res) => {
    const token = bearer(req);
    if (!token) return res.status(401).json({ exito: false, codigo: 'NO_AUTENTICADO', mensaje: 'Se requiere un token Bearer.' });
    let claims;
    try { claims = await verificador.verificar(token); }
    catch (error) { return res.status(error.codigo === 'AUTH0_NO_CONFIGURADO' ? 503 : 401).json({ exito: false, codigo: error.codigo ?? 'TOKEN_INVALIDO', mensaje: error.codigo ? error.message : 'Token inválido o expirado.' }); }
    try {
      const capacidades = capacidadesDesdeClaims(claims, config.claimsNamespace);
      const onboarding = req.method === 'POST' && req.originalUrl === '/api/v1/usuarios/onboarding';
      if (!capacidades.length && !onboarding) return res.status(403).json({ exito: false, codigo: 'CAPACIDADES_INSUFICIENTES', mensaje: 'La identidad no contiene capacidades reconocidas.' });
      const esFinanzas = /^\/(cuotas|pagos|garantias|cargos)(\/|$)/.test(req.path) || /^\/contratos\/[^/]+\/(cuotas|pagos|garantia|cargos|liquidacion-garantia)(\/|$)/.test(req.path);
      const prefijo = req.path.startsWith('/usuarios') ? '/usuarios'
        : req.path.startsWith('/propiedades') || req.path.startsWith('/unidades') ? '/propiedades'
        : esFinanzas ? '/finanzas'
        : req.path.startsWith('/contratos') || req.path.startsWith('/invitaciones') || req.path.startsWith('/renovaciones') ? '/arrendamientos' : null;
      if (!prefijo) return res.status(404).json({ exito: false, codigo: 'RUTA_NO_ENCONTRADA', mensaje: 'Ruta no encontrada.' });
      const base = prefijo === '/usuarios' ? config.usuariosUrl : prefijo === '/propiedades' ? config.propiedadesUrl : prefijo === '/arrendamientos' ? config.arrendamientosUrl : config.finanzasUrl;
      const path = req.originalUrl;
      const headers = { ...crearCabecerasContexto({ secret: config.internalSecret, method: req.method, path, userId: uuidIdentidad(claims.sub, config.identityNamespace), capabilities: capacidades.length ? capacidades : ['ONBOARDING'], externalSubject: claims.sub, nonce: randomUUID(), verifiedEmail: prefijo === '/usuarios' ? correoVerificadoDesdeClaims(claims, config.claimsNamespace) : undefined }), accept: 'application/json' };
      if (req.get('content-type')) headers['content-type'] = req.get('content-type');
      const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
      try {
        const respuesta = await fetchImpl(`${base}${path}`, { method: req.method, headers, body: ['GET','HEAD'].includes(req.method) ? undefined : req.body, signal: controller.signal });
        res.status(respuesta.status); const tipo = respuesta.headers.get('content-type'); if (tipo) res.type(tipo); for (const nombre of ['content-disposition', 'cache-control']) { const valor = respuesta.headers.get(nombre); if (valor) res.set(nombre, valor); } res.send(Buffer.from(await respuesta.arrayBuffer()));
      } catch { res.status(503).json({ exito: false, codigo: 'SERVICIO_NO_DISPONIBLE', mensaje: `El servicio ${prefijo.slice(1)} no está disponible.` }); }
      finally { clearTimeout(timeout); }
    } catch { res.status(500).json({ exito: false, codigo: 'ERROR_INTERNO', mensaje: 'Error interno del Gateway.' }); }
  });
  return app;
}
