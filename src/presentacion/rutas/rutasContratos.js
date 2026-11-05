import { Router } from 'express';
import { autorizarRoles } from '../middlewares/autorizarRoles.js';
import { validar } from '../middlewares/validar.js';
import { contratoIdParams, crearContratoSchema, modificarCuotaSchema, rechazarPagoSchema, registrarCargoSchema, registrarGarantiaSchema, registrarPagoSchema } from '../validadores/esquemasContratos.js';

export function crearRutasContratos({ middlewareAutenticacion, controlador }) {
  const rutas = Router();
  const autenticar = [middlewareAutenticacion];
  rutas.post('/contratos', ...autenticar, autorizarRoles('ARRENDADOR'), validar(crearContratoSchema), controlador.crear);
  rutas.post('/contratos/:id/aceptar-condiciones', ...autenticar, autorizarRoles('ARRENDATARIO'), validar(contratoIdParams, 'params'), controlador.aceptarCondiciones);
  rutas.post('/contratos/:id/garantia', ...autenticar, autorizarRoles('ARRENDATARIO'), validar(contratoIdParams, 'params'), validar(registrarGarantiaSchema), controlador.registrarGarantia);
  rutas.post('/contratos/:id/garantia/confirmar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.confirmarGarantia);
  rutas.post('/contratos/:id/activar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.activar);
  rutas.post('/contratos/:id/finalizar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.finalizar);
  rutas.get('/contratos/:id/cuotas', ...autenticar, autorizarRoles('ARRENDADOR', 'ARRENDATARIO'), validar(contratoIdParams, 'params'), controlador.listarCuotas);
  rutas.post('/contratos/:id/cuotas', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.generarCuota);
  rutas.post('/cuotas/:id/pagos', ...autenticar, autorizarRoles('ARRENDATARIO'), validar(contratoIdParams, 'params'), validar(registrarPagoSchema), controlador.registrarPago);
  rutas.post('/pagos/:id/aprobar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.aprobarPago);
  rutas.post('/pagos/:id/rechazar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), validar(rechazarPagoSchema), controlador.rechazarPago);
  rutas.get('/cuotas/:id/mora', ...autenticar, autorizarRoles('ARRENDADOR', 'ARRENDATARIO'), validar(contratoIdParams, 'params'), controlador.consultarMora);
  rutas.patch('/cuotas/:id', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), validar(modificarCuotaSchema), controlador.modificarCuota);
  rutas.post('/contratos/:id/cargos', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), validar(registrarCargoSchema), controlador.registrarCargo);
  rutas.post('/cargos/:id/aprobar', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.aprobarCargo);
  rutas.post('/contratos/:id/liquidacion-garantia', ...autenticar, autorizarRoles('ARRENDADOR'), validar(contratoIdParams, 'params'), controlador.liquidarGarantia);
  return rutas;
}
