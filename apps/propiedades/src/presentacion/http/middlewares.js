import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export const validar = (esquema, origen = 'body') => (req, res, next) => {
  const resultado = esquema.safeParse(req[origen]);
  if (!resultado.success) return res.status(400).json({ exito: false, codigo: 'DATOS_INVALIDOS',
    mensaje: 'Revise los datos enviados.', detalles: resultado.error.issues.map((issue) => ({ campo: issue.path.join('.'), mensaje: issue.message })) });
  req.datosValidados ??= {}; req.datosValidados[origen] = resultado.data; return next();
};

export const exigirCapacidad = (capacidad) => (req, res, next) => req.usuario?.capacidades?.includes(capacidad)
  ? next()
  : res.status(403).json({ exito: false, codigo: 'ACCESO_DENEGADO', mensaje: 'No tiene permisos para esta operación.' });

export function manejarError(error, _req, res, _next) {
  if (error instanceof ErrorDominio) {
    const estado = error.codigo.endsWith('_NO_ENCONTRADA') ? 404 : 409;
    return res.status(estado).json({ exito: false, codigo: error.codigo, mensaje: error.message });
  }
  if (error?.code === 'P2002') return res.status(409).json({ exito: false, codigo: 'CODIGO_DUPLICADO', mensaje: 'El código ya existe.' });
  if (error?.type === 'entity.parse.failed') return res.status(400).json({ exito: false, codigo: 'JSON_INVALIDO', mensaje: 'Formato JSON inválido.' });
  return res.status(500).json({ exito: false, codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor.' });
}
