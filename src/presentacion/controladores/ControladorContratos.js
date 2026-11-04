import { GestionarContratos } from '../../aplicacion/casos-uso/GestionarContratos.js';
import { GestionarCuotasPagos } from '../../aplicacion/casos-uso/GestionarCuotasPagos.js';
import { GestionarLiquidacionGarantia } from '../../aplicacion/casos-uso/GestionarLiquidacionGarantia.js';
import { obtenerPrisma } from '../../infraestructura/persistencia/clientePrisma.js';
import { RepositorioContratosPrisma } from '../../infraestructura/repositorios/RepositorioContratosPrisma.js';

const accion = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

function dependencias() {
  const repositorio = new RepositorioContratosPrisma(obtenerPrisma());
  const reloj = () => new Date();
  return {
    contratos: new GestionarContratos({ repositorio, reloj }),
    cuotas: new GestionarCuotasPagos({ repositorio, reloj, porcentajeMoraDiaria: Number(process.env.MORA_PORCENTAJE_DIARIO ?? 1) }),
    liquidacion: new GestionarLiquidacionGarantia({ repositorio, reloj })
  };
}

export function crearControladorContratos(fabrica = dependencias) {
  return {
    crear: accion(async (req, res) => res.status(201).json({ exito: true, datos: await fabrica().contratos.crear(req.datosValidados.body, req.usuario.id) })),
    aceptarCondiciones: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().contratos.aceptarCondiciones(req.params.id, req.usuario.id) })),
    registrarGarantia: accion(async (req, res) => res.status(201).json({ exito: true, datos: await fabrica().contratos.registrarGarantia(req.params.id, req.usuario.id, req.datosValidados.body) })),
    confirmarGarantia: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().contratos.confirmarGarantia(req.params.id, req.usuario.id) })),
    activar: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().contratos.activar(req.params.id, req.usuario.id) })),
    finalizar: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().contratos.finalizar(req.params.id, req.usuario.id) })),
    listarCuotas: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().cuotas.listar(req.params.id, req.usuario) })),
    generarCuota: accion(async (req, res) => res.status(201).json({ exito: true, datos: await fabrica().cuotas.generarSiguiente(req.params.id, req.usuario.id) })),
    registrarPago: accion(async (req, res) => res.status(201).json({ exito: true, datos: await fabrica().cuotas.registrarPago(req.params.id, req.usuario.id, req.datosValidados.body) })),
    aprobarPago: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().cuotas.aprobarPago(req.params.id, req.usuario.id) })),
    rechazarPago: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().cuotas.rechazarPago(req.params.id, req.usuario.id, req.datosValidados.body.observacion) })),
    consultarMora: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().cuotas.consultarMora(req.params.id, req.usuario) })),
    modificarCuota: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().cuotas.modificarCanon(req.params.id, req.usuario.id, req.datosValidados.body.canonBase) })),
    registrarCargo: accion(async (req, res) => res.status(201).json({ exito: true, datos: await fabrica().liquidacion.registrarCargo(req.params.id, req.usuario.id, req.datosValidados.body) })),
    aprobarCargo: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().liquidacion.aprobarCargo(req.params.id, req.usuario.id) })),
    liquidarGarantia: accion(async (req, res) => res.json({ exito: true, datos: await fabrica().liquidacion.liquidar(req.params.id, req.usuario.id) }))
  };
}

export const controladorContratos = crearControladorContratos();
