const accion = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

function serializar(invitacion) {
  const {
    hashToken: _hashToken,
    eventos: _eventos,
    ...datos
  } = invitacion;
  return datos;
}

function identidadDestinatario(req) {
  const desarrollo = process.env.AUTH_MODO === 'desarrollo' && process.env.NODE_ENV !== 'production';
  return {
    usuarioId: req.usuario.id,
    correo: desarrollo ? req.usuario.correo : req.identidadAutenticada?.correo,
    correoVerificado: desarrollo ? true : req.identidadAutenticada?.correoVerificado === true
  };
}

export function crearControladorInvitaciones(casosUso) {
  return {
    crear: accion(async (req, res) => {
      const resultado = await casosUso.crear.ejecutar(req.datosValidados.body, req.usuario.id);
      return res.status(201).json({ exito: true, datos: serializar(resultado) });
    }),
    listarArrendador: accion(async (req, res) => {
      const resultado = await casosUso.consultar.porArrendador(req.usuario.id);
      return res.json({ exito: true, datos: resultado.map(serializar) });
    }),
    listarArrendatario: accion(async (req, res) => {
      const resultado = await casosUso.consultar.porArrendatario(identidadDestinatario(req));
      return res.json({ exito: true, datos: resultado.map(serializar) });
    }),
    aceptar: accion(async (req, res) => {
      const resultado = await casosUso.aceptar.ejecutar(req.datosValidados.body.token, identidadDestinatario(req));
      return res.json({ exito: true, datos: serializar(resultado) });
    }),
    rechazar: accion(async (req, res) => {
      const resultado = await casosUso.rechazar.ejecutar(req.datosValidados.body.token, identidadDestinatario(req));
      return res.json({ exito: true, datos: serializar(resultado) });
    }),
    cancelar: accion(async (req, res) => {
      const resultado = await casosUso.cancelar.ejecutar(req.params.id, req.usuario.id);
      return res.json({ exito: true, datos: serializar(resultado) });
    }),
    reenviar: accion(async (req, res) => {
      const resultado = await casosUso.reenviar.ejecutar(req.params.id, req.usuario.id);
      return res.json({ exito: true, datos: serializar(resultado) });
    })
  };
}
