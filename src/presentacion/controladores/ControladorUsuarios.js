function serializar(usuario) {
  const { id, nombre, apellido, correo, celular, rol, capacidades, creadoEn } = usuario;
  return { id, nombre, apellido, correo, celular, roles: capacidades, rol, creadoEn };
}

const accion = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

export function crearControladorUsuarios({ registrar, actualizarPerfil }) {
  return {
    registrar: accion(async (req, res) => res.status(201).json({
      exito: true,
      datos: serializar(await registrar.ejecutar(req.identidadAutenticada, req.datosValidados.body))
    })),
    obtenerActual: (req, res) => res.json({ exito: true, datos: serializar(req.usuario) }),
    actualizarActual: accion(async (req, res) => res.json({
      exito: true,
      datos: serializar(await actualizarPerfil.ejecutar(req.usuario.id, req.datosValidados.body))
    }))
  };
}
