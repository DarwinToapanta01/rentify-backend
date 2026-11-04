export const autorizarRoles = (...rolesPermitidos) => (req, res, next) => {
  if (!req.usuario) {
    return res.status(401).json({ exito: false, codigo: 'NO_AUTENTICADO', mensaje: 'La solicitud no está autenticada.' });
  }
  if (!rolesPermitidos.includes(req.usuario.rol)) {
    return res.status(403).json({ exito: false, codigo: 'ACCESO_DENEGADO', mensaje: 'No tiene permisos para realizar esta operación.' });
  }
  return next();
};
