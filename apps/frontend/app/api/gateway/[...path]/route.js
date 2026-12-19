import { auth0 } from '@/lib/auth0.js';
import { reenviarGateway } from '@/lib/gateway-proxy.js';

export const dynamic = 'force-dynamic';

function reenviar(request, contexto) {
  return reenviarGateway(request, contexto, {
    auth0, gateway: process.env.GATEWAY_INTERNAL_URL,
    timeoutMs: Number(process.env.FRONTEND_GATEWAY_TIMEOUT_MS ?? 6000)
  });
}

export const GET = reenviar;
export const POST = reenviar;
export const PATCH = reenviar;
export const PUT = reenviar;
export const DELETE = reenviar;
