export class ErrorApi extends Error {
  constructor(status, body) { super(body?.mensaje ?? body?.detail?.mensaje ?? `Solicitud fallida (${status})`); this.status = status; this.codigo = body?.codigo ?? body?.detail?.codigo ?? 'ERROR_HTTP'; this.body = body; }
}

export async function api(path, options = {}) {
  const response = await fetch(`/api/gateway/${path.replace(/^\//, '')}`, {
    method: options.method ?? 'GET', headers: options.body ? { 'content-type': 'application/json' } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined, cache: 'no-store', signal: options.signal
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ErrorApi(response.status, body);
  return body?.datos ?? body;
}

export const mensajeError = (error) => error?.status === 503 ? 'Servicio temporalmente no disponible. Restáurelo y vuelva a intentar.' : error?.message ?? 'No se pudo completar la operación.';
