import { ObtenerUsuarioActual } from '../../aplicacion/casos-uso/ObtenerUsuarioActual.js';
import { VerificadorTokenAuth0 } from '../../infraestructura/autenticacion/VerificadorTokenAuth0.js';
import { obtenerPrisma } from '../../infraestructura/persistencia/clientePrisma.js';
import { RepositorioUsuariosPrisma } from '../../infraestructura/repositorios/RepositorioUsuariosPrisma.js';

const responder = (res, estado, codigo, mensaje) => res.status(estado).json({ exito: false, codigo, mensaje });

export function crearAutenticar({
  verificador = new VerificadorTokenAuth0(),
  repositorioUsuarios = new RepositorioUsuariosPrisma(obtenerPrisma()),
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
      const autorizacion = req.get('authorization') ?? '';
      const coincidencia = /^Bearer\s+([^\s]+)$/i.exec(autorizacion);
      if (!coincidencia) return responder(res, 401, 'NO_AUTENTICADO', 'Se requiere un token Bearer.');

      let identidad;
      try {
        identidad = await verificador.verificar(coincidencia[1]);
      } catch (error) {
        if (error?.codigo === 'AUTH0_NO_CONFIGURADO') return responder(res, 503, error.codigo, error.message);
        return responder(res, 401, 'TOKEN_INVALIDO', 'El token es inválido o expiró.');
      }

      try {
        req.usuario = await new ObtenerUsuarioActual(repositorioUsuarios).ejecutar(identidad.identidadExterna);
      } catch (error) {
        if (error?.codigo === 'USUARIO_NO_REGISTRADO') return responder(res, 403, error.codigo, error.message);
        throw error;
      }
      req.autenticacion = identidad.claims;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export const autenticar = crearAutenticar();
