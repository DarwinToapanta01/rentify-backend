import { auth0 } from '@/lib/auth0.js';

export const dynamic = 'force-dynamic';
const permitidos = /^[a-zA-Z0-9_-]+$/;

async function reenviar(request, contexto) {
  const { path = [] } = await contexto.params;
  if (!path.length || path.some((segmento) => !permitidos.test(segmento))) {
    return Response.json({ exito: false, codigo: 'RUTA_INVALIDA', mensaje: 'Ruta no permitida.' }, { status: 400 });
  }
  try {
    const session = await auth0.getSession();
    if (!session) return Response.json({ exito: false, codigo: 'NO_AUTENTICADO', mensaje: 'Inicie sesión.' }, { status: 401 });
    const { token } = await auth0.getAccessToken();
    const gateway = process.env.GATEWAY_INTERNAL_URL;
    if (!gateway) throw new Error('GATEWAY_NO_CONFIGURADO');
    const entrada = new URL(request.url);
    const destino = `${gateway.replace(/\/$/, '')}/api/v1/${path.join('/')}${entrada.search}`;
    const headers = { authorization: `Bearer ${token}`, accept: 'application/json' };
    const tipo = request.headers.get('content-type'); if (tipo) headers['content-type'] = tipo;
    const respuesta = await fetch(destino, {
      method: request.method, headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      signal: AbortSignal.timeout(Number(process.env.FRONTEND_GATEWAY_TIMEOUT_MS ?? 6000)), cache: 'no-store'
    });
    return new Response(respuesta.body, { status: respuesta.status, headers: { 'content-type': respuesta.headers.get('content-type') ?? 'application/json' } });
  } catch (error) {
    const autenticacion = error?.code === 'missing_session' || error?.name === 'AccessTokenError';
    return Response.json({ exito: false, codigo: autenticacion ? 'NO_AUTENTICADO' : 'GATEWAY_NO_DISPONIBLE', mensaje: autenticacion ? 'La sesión expiró.' : 'No se pudo contactar al API Gateway.' }, { status: autenticacion ? 401 : 503 });
  }
}

export const GET = reenviar;
export const POST = reenviar;
export const PATCH = reenviar;
export const PUT = reenviar;
export const DELETE = reenviar;
