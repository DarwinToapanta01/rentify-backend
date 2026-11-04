export function obtenerUsuarioActual(req, res) {
  const { id, nombre, apellido, correo, celular, rol, creadoEn } = req.usuario;
  return res.json({ exito: true, datos: { id, nombre, apellido, correo, celular, rol, creadoEn } });
}
