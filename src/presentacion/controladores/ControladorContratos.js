const accion = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

export function crearControladorContratos(casosUso) {
  return {
    crear: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.contratos.crear(req.datosValidados.body, req.usuario.id) })),
    aceptarCondiciones: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.aceptarCondiciones(req.params.id, req.usuario.id) })),
    registrarGarantia: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.contratos.registrarGarantia(req.params.id, req.usuario.id, req.datosValidados.body) })),
    confirmarGarantia: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.confirmarGarantia(req.params.id, req.usuario.id) })),
    activar: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.activar(req.params.id, req.usuario.id) })),
    finalizar: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.finalizar(req.params.id, req.usuario.id) })),
    listarCuotas: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.listar(req.params.id, req.usuario) })),
    generarCuota: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.cuotas.generarSiguiente(req.params.id, req.usuario.id) })),
    registrarPago: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.cuotas.registrarPago(req.params.id, req.usuario.id, req.datosValidados.body) })),
    aprobarPago: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.aprobarPago(req.params.id, req.usuario.id) })),
    rechazarPago: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.rechazarPago(req.params.id, req.usuario.id, req.datosValidados.body.observacion) })),
    consultarMora: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.consultarMora(req.params.id, req.usuario) })),
    modificarCuota: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.modificarCanon(req.params.id, req.usuario.id, req.datosValidados.body.canonBase) })),
    registrarCargo: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.liquidacion.registrarCargo(req.params.id, req.usuario.id, req.datosValidados.body) })),
    aprobarCargo: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.liquidacion.aprobarCargo(req.params.id, req.usuario.id) })),
    liquidarGarantia: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.liquidacion.liquidar(req.params.id, req.usuario.id) }))
  };
}
