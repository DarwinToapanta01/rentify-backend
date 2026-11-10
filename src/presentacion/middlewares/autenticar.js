import { ObtenerUsuarioActual } from '../../aplicacion/casos-uso/ObtenerUsuarioActual.js';

const responder = (res, estado, codigo, mensaje) => res.status(estado).json({ exito: false, codigo, mensaje });

function extraerBearer(req) {
  const autorizacion = req.get('authorization') ?? '';
  return /^Bearer\s+([^\s]+)$/i.exec(autorizacion)?.[1];
}

async function verificarBearer(req, res, verificador) {
  const token = extraerBearer(req);
  if (!token) {
    responder(res, 401, 'NO_AUTENTICADO', 'Se requiere un token Bearer.');
    return null;
  }
  try {
    return await verificador.verificar(token);
  } catch (error) {
    if (error?.codigo === 'AUTH0_NO_CONFIGURADO') responder(res, 503, error.codigo, error.message);
    else responder(res, 401, 'TOKEN_INVALIDO', 'El token es inválido o expiró.');
    return null;
  }
}

// Valida Auth0 sin exigir que la identidad ya exista en PostgreSQL.
export function crearVerificarTokenAuth0({ verificador } = {}) {
  return async function verificarTokenAuth0(req, res, next) {
    try {
      const identidad = await verificarBearer(req, res, verificador);
      if (!identidad) return;
      req.identidadAutenticada = identidad;
      req.autenticacion = identidad.claims;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export function crearAutenticar({
  verificador,
  repositorioUsuarios,
  obtenerModo = () => process.env.AUTH_MODO,
  obtenerEntorno = () => process.env.NODE_ENV
} = {}) {
  return async function autenticarSolicitud(req, res, next) {
    try {
      const modo = obtenerModo();
      if (modo === 'desarrollo') {
        if (obtenerEntorno() === 'production') {
          return responder(res, 503, 'CONFIGURACION_AUTENTICACION_INSEGURA', 'El modo de desarrollo está deshabilitado en producción.');
        }
        const id = req.get('x-usuario-demo');
        if (!id || !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(id)) {
          return responder(res, 401, 'NO_AUTENTICADO', 'Indique un usuario de desarrollo válido.');
        }
        const usuario = await repositorioUsuarios.buscarPorId(id);
        if (!usuario) return responder(res, 401, 'NO_AUTENTICADO', 'El usuario de desarrollo no existe.');
        req.usuario = usuario;
        return next();
      }

      if (modo !== 'auth0') {
        return responder(res, 503, 'AUTENTICACION_NO_CONFIGURADA', 'Configure AUTH_MODO como auth0 o desarrollo.');
      }
      const identidad = await verificarBearer(req, res, verificador);
      if (!identidad) return;

      try {
        req.usuario = await new ObtenerUsuarioActual(repositorioUsuarios).ejecutar(identidad.identidadExterna);
      } catch (error) {
        if (error?.codigo === 'USUARIO_NO_REGISTRADO') return responder(res, 403, error.codigo, error.message);
        throw error;
      }
      req.identidadAutenticada = identidad;
      req.autenticacion = identidad.claims;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
