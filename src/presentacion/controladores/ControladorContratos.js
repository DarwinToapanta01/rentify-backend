const accion = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

export function crearControladorContratos(casosUso) {
  return {
    listarContratos: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.listarContratos(req.usuario, req.datosValidados.query) })),
    obtenerContrato: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.obtenerContrato(req.params.id, req.usuario) })),
    crear: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.contratos.crear(req.datosValidados.body, req.usuario.id) })),
    aceptarCondiciones: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.aceptarCondiciones(req.params.id, req.usuario.id) })),
    registrarGarantia: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.contratos.registrarGarantia(req.params.id, req.usuario.id, req.datosValidados.body) })),
    confirmarGarantia: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.confirmarGarantia(req.params.id, req.usuario.id) })),
    activar: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.activar(req.params.id, req.usuario.id) })),
    finalizar: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.contratos.finalizar(req.params.id, req.usuario.id) })),
    consultarSituaciones: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.ciclo.consultarSituaciones(req.usuario, req.datosValidados.query) })),
    proponerRenovacion: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.ciclo.proponerRenovacion(req.params.id, req.usuario.id, req.datosValidados.body) })),
    listarRenovaciones: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.ciclo.listarRenovaciones(req.params.id, req.usuario.id) })),
    aceptarRenovacion: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.ciclo.aceptarRenovacion(req.params.renovacionId, req.usuario.id) })),
    rechazarRenovacion: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.ciclo.rechazarRenovacion(req.params.renovacionId, req.usuario.id) })),
    consultarOcupacion: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.ciclo.consultarOcupacion(req.params.id, req.usuario.id) })),
    solicitarEntrega: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.ciclo.solicitarEntrega(req.params.id, req.usuario.id) })),
    confirmarEntrega: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.ciclo.confirmarEntrega(req.params.id, req.usuario.id) })),
    listarCuotas: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.listarCuotas(req.params.id, req.usuario, req.datosValidados.query) })),
    listarPagos: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.listarPagos(req.params.id, req.usuario, req.datosValidados.query) })),
    obtenerGarantia: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.obtenerGarantia(req.params.id, req.usuario) })),
    listarCargos: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.listarCargos(req.params.id, req.usuario, req.datosValidados.query) })),
    generarCuota: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.cuotas.generarSiguiente(req.params.id, req.usuario.id) })),
    registrarPago: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.cuotas.registrarPago(req.params.id, req.usuario.id, req.datosValidados.body) })),
    aprobarPago: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.aprobarPago(req.params.id, req.usuario.id) })),
    rechazarPago: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.rechazarPago(req.params.id, req.usuario.id, req.datosValidados.body.observacion) })),
    consultarMora: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.consultarMora(req.params.id, req.usuario) })),
    modificarCuota: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.cuotas.modificarCanon(req.params.id, req.usuario.id, req.datosValidados.body.canonBase) })),
    registrarCargo: accion(async (req, res) => res.status(201).json({ exito: true, datos: await casosUso.liquidacion.registrarCargo(req.params.id, req.usuario.id, req.datosValidados.body) })),
    aprobarCargo: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.liquidacion.aprobarCargo(req.params.id, req.usuario.id) })),
    liquidarGarantia: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.liquidacion.liquidar(req.params.id, req.usuario.id) })),
    resumenArrendador: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.resumenArrendador(req.usuario.id) })),
    resumenArrendatario: accion(async (req, res) => res.json({ exito: true, datos: await casosUso.consultas.resumenArrendatario(req.usuario.id) }))
  };
}
