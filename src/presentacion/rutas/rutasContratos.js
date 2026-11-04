import { Router } from 'express';
import { controladorContratos } from '../controladores/ControladorContratos.js';
import { autenticar } from '../middlewares/autenticar.js';
import { autorizarRoles } from '../middlewares/autorizarRoles.js';
import { validar } from '../middlewares/validar.js';
import { contratoIdParams, crearContratoSchema, modificarCuotaSchema, rechazarPagoSchema, registrarCargoSchema, registrarGarantiaSchema, registrarPagoSchema } from '../validadores/esquemasContratos.js';

export function crearRutasContratos({ middlewareAutenticacion = autenticar, controlador = controladorContratos } = {}) {
  const rutas = Router();
  rutas.use(middlewareAutenticacion);
  rutas.post('/contratos', autorizarRoles('ARRENDADOR'), validar(crearContratoSchema), controlador.crear);
  rutas.post('/contratos/:id/aceptar-condiciones', autorizarRoles('ARRENDATARIO'), validar(contratoIdParams, 'params'), controlador.aceptarCondiciones);
  rutas.post('/contratos/:id/garantia', autorizarRoles('ARRENDATARIO'), validar(contratoIdParams, 'params'), validar(registrarGarantiaSchema), controlador.registrarGarantia);
  rutas.post('/contratos/:id/garantia/confirmar', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.confirmarGarantia);
  rutas.post('/contratos/:id/activar', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.activar);
  rutas.post('/contratos/:id/finalizar', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.finalizar);
  rutas.get('/contratos/:id/cuotas', autorizarRoles('ARRENDADOR', 'ARRENDATARIO'), validar(contratoIdParams, 'params'), controlador.listarCuotas);
  rutas.post('/contratos/:id/cuotas', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.generarCuota);
  rutas.post('/cuotas/:id/pagos', autorizarRoles('ARRENDATARIO'), validar(contratoIdParams, 'params'), validar(registrarPagoSchema), controlador.registrarPago);
  rutas.post('/pagos/:id/aprobar', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.aprobarPago);
  rutas.post('/pagos/:id/rechazar', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), validar(rechazarPagoSchema), controlador.rechazarPago);
  rutas.get('/cuotas/:id/mora', autorizarRoles('ARRENDADOR', 'ARRENDATARIO'), validar(contratoIdParams, 'params'), controlador.consultarMora);
  rutas.patch('/cuotas/:id', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), validar(modificarCuotaSchema), controlador.modificarCuota);
  rutas.post('/contratos/:id/cargos', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), validar(registrarCargoSchema), controlador.registrarCargo);
  rutas.post('/cargos/:id/aprobar', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.aprobarCargo);
  rutas.post('/contratos/:id/liquidacion-garantia', autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.liquidarGarantia);
  return rutas;
}

export const rutasContratos = crearRutasContratos();
