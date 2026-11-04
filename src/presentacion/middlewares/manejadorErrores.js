import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
export function manejadorErrores(error, _req, res, _next) {
  if (error instanceof ErrorDominio) {
    const prohibidos = new Set(['DESTINATARIO_NO_AUTORIZADO', 'CORREO_NO_VERIFICADO', 'ACCESO_DENEGADO']);
    const estado = error.codigo.endsWith('_NO_ENCONTRADA') || error.codigo.endsWith('_NO_ENCONTRADO')
      ? 404
      : prohibidos.has(error.codigo) ? 403 : 409;
    return res.status(estado).json({ exito: false, codigo: error.codigo, mensaje: error.message });
  }
  if (error?.code === 'P2002') return res.status(409).json({ exito: false, codigo: 'CODIGO_DUPLICADO', mensaje: 'El código ya existe en esta propiedad.' });
  if (error?.code === 'P2025') return res.status(404).json({ exito: false, codigo: 'RECURSO_NO_ENCONTRADO', mensaje: 'Registro no encontrado.' });
  if (error?.message?.includes('CUOTA_PAGADA_INMUTABLE')) return res.status(409).json({ exito: false, codigo: 'CUOTA_PAGADA_INMUTABLE', mensaje: 'Una cuota pagada no puede modificarse ni eliminarse.' });
  if (error?.type === 'entity.parse.failed') return res.status(400).json({ exito: false, codigo: 'JSON_INVALIDO', mensaje: 'Formato JSON inválido.' });
  console.error(error);
  return res.status(500).json({ exito: false, codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor.' });
}
