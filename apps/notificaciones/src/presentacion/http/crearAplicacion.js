import express from 'express';

export function manejadorErrores(error, _req, res, _next) {
  console.error('Error HTTP no controlado', { message: error.message });
  res.status(500).json({ status: 'error', code: 'INTERNAL_ERROR' });
}

export function crearAplicacion({ serviceName, version, estaListo = () => true }) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (_req, res) => {
    const listo = estaListo();
    res.status(listo ? 200 : 503).json({ status: listo ? 'ok' : 'unavailable', service: serviceName, version });
  });
  app.use((_req, res) => res.status(404).json({ status: 'error', code: 'ROUTE_NOT_FOUND' }));
  app.use(manejadorErrores);
  return app;
}
