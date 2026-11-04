import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export function manejadorErrores(error, _req, res, _next) {
  if (error instanceof ErrorDominio) {
    return res.status(409).json({ exito: false, codigo: error.codigo, mensaje: error.message });
  }
  console.error(error);
  return res.status(500).json({ exito: false, codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor.' });
}
