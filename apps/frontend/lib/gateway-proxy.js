const permitidos = /^[a-zA-Z0-9_-]+$/;
const privado = { 'cache-control': 'private, no-store' };
const errorJson = (status, codigo, mensaje) => Response.json({ exito: false, codigo, mensaje }, { status, headers: privado });

export async function reenviarGateway(request, contexto, { auth0, gateway, timeoutMs = 6000, fetchImpl = fetch }) {
  const { path = [] } = await contexto.params;
  if (!path.length || path.some(segmento => !permitidos.test(segmento))) {
    return errorJson(400, 'RUTA_INVALIDA', 'Ruta no permitida.');
  }
  try {
    const session = await auth0.getSession();
    if (!session) return errorJson(401, 'NO_AUTENTICADO', 'Inicie sesión.');
    const { token } = await auth0.getAccessToken();
    if (!gateway) throw new Error('GATEWAY_NO_CONFIGURADO');
    const entrada = new URL(request.url);
    const destino = `${gateway.replace(/\/$/, '')}/api/v1/${path.join('/')}${entrada.search}`;
    const documento = request.method === 'GET' && path[0] === 'contratos' && path[2] === 'documento' && (path.length === 3 || (path.length === 4 && path[3] === 'firmado'));
    const headers = { authorization: `Bearer ${token}`, accept: documento ? 'application/pdf, application/json' : 'application/json' };
    const tipo = request.headers.get('content-type');
    if (tipo) headers['content-type'] = tipo;
    const respuesta = await fetchImpl(destino, {
      method: request.method, headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      signal: AbortSignal.timeout(timeoutMs), cache: 'no-store'
    });
    const tipoRespuesta = respuesta.headers.get('content-type') ?? 'application/json';
    const salida = { ...privado, 'content-type': tipoRespuesta };
    if (documento && respuesta.ok && /^application\/pdf(?:\s*;|$)/i.test(tipoRespuesta)) {
      salida['content-disposition'] = path[3] === 'firmado' ? 'attachment; filename="contrato-firmado.pdf"' : 'attachment; filename="contrato.pdf"';
    }
    return new Response(respuesta.body, { status: respuesta.status, headers: salida });
  } catch (error) {
    const autenticacion = error?.code === 'missing_session' || error?.name === 'AccessTokenError';
    return errorJson(autenticacion ? 401 : 503, autenticacion ? 'NO_AUTENTICADO' : 'GATEWAY_NO_DISPONIBLE', autenticacion ? 'La sesión expiró.' : 'No se pudo contactar al API Gateway.');
  }
}
