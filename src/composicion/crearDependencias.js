import { AceptarInvitacion } from '../aplicacion/casos-uso/AceptarInvitacion.js';
import { ActualizarPerfilUsuario } from '../aplicacion/casos-uso/ActualizarPerfilUsuario.js';
import { CancelarInvitacion } from '../aplicacion/casos-uso/CancelarInvitacion.js';
import { ConsultarInvitaciones } from '../aplicacion/casos-uso/ConsultarInvitaciones.js';
import { ConsultarPaneles } from '../aplicacion/casos-uso/ConsultarPaneles.js';
import { CrearInvitacion } from '../aplicacion/casos-uso/CrearInvitacion.js';
import { GestionarContratos } from '../aplicacion/casos-uso/GestionarContratos.js';
import { GestionarCicloContrato } from '../aplicacion/casos-uso/GestionarCicloContrato.js';
import { GestionarCuotasPagos } from '../aplicacion/casos-uso/GestionarCuotasPagos.js';
import { GestionarLiquidacionGarantia } from '../aplicacion/casos-uso/GestionarLiquidacionGarantia.js';
import { GestionarPropiedades } from '../aplicacion/casos-uso/GestionarPropiedades.js';
import { RechazarInvitacion } from '../aplicacion/casos-uso/RechazarInvitacion.js';
import { ReenviarInvitacion } from '../aplicacion/casos-uso/ReenviarInvitacion.js';
import { RegistrarUsuarioAutenticado } from '../aplicacion/casos-uso/RegistrarUsuarioAutenticado.js';
import { GeneradorTokensInvitacionSeguro } from '../infraestructura/autenticacion/GeneradorTokensInvitacionSeguro.js';
import { VerificadorTokenAuth0 } from '../infraestructura/autenticacion/VerificadorTokenAuth0.js';
import { crearServicioCorreoInvitaciones } from '../infraestructura/correo/crearServicioCorreoInvitaciones.js';
import { crearIntegracionOutboxInvitaciones } from './crearIntegracionOutboxInvitaciones.js';
import { obtenerPrisma } from '../infraestructura/persistencia/clientePrisma.js';
import { RepositorioContratosPrisma } from '../infraestructura/repositorios/RepositorioContratosPrisma.js';
import { RepositorioConsultasPanelesPrisma } from '../infraestructura/repositorios/RepositorioConsultasPanelesPrisma.js';
import { RepositorioInvitacionesPrisma } from '../infraestructura/repositorios/RepositorioInvitacionesPrisma.js';
import { RepositorioPropiedadesPrisma } from '../infraestructura/repositorios/RepositorioPropiedadesPrisma.js';
import { RepositorioUsuariosPrisma } from '../infraestructura/repositorios/RepositorioUsuariosPrisma.js';
import { crearControladorContratos } from '../presentacion/controladores/ControladorContratos.js';
import { crearControladorInvitaciones } from '../presentacion/controladores/ControladorInvitaciones.js';
import { crearControladorPropiedades } from '../presentacion/controladores/ControladorPropiedades.js';
import { crearControladorUsuarios } from '../presentacion/controladores/ControladorUsuarios.js';
import { crearAutenticar, crearVerificarTokenAuth0 } from '../presentacion/middlewares/autenticar.js';

export function crearDependencias({
  prisma = obtenerPrisma(),
  reloj = () => new Date(),
  verificador = new VerificadorTokenAuth0(),
  generadorTokens = new GeneradorTokensInvitacionSeguro(),
  servicioCorreo = crearServicioCorreoInvitaciones()
} = {}) {
  const repositorioUsuarios = new RepositorioUsuariosPrisma(prisma);
  const repositorioPropiedades = new RepositorioPropiedadesPrisma(prisma);
  const repositorioInvitaciones = new RepositorioInvitacionesPrisma(prisma);
  const repositorioContratos = new RepositorioContratosPrisma(prisma);
  const repositorioConsultasPaneles = new RepositorioConsultasPanelesPrisma(prisma);
  const integracionOutbox = crearIntegracionOutboxInvitaciones({ prisma });

  const casosContratos = {
    consultas: new ConsultarPaneles(repositorioConsultasPaneles),
    ciclo: new GestionarCicloContrato({ repositorio: repositorioContratos, reloj }),
    contratos: new GestionarContratos({ repositorio: repositorioContratos, reloj }),
    cuotas: new GestionarCuotasPagos({
      repositorio: repositorioContratos,
      reloj,
      porcentajeMoraDiaria: Number(process.env.MORA_PORCENTAJE_DIARIO ?? 1)
    }),
    liquidacion: new GestionarLiquidacionGarantia({ repositorio: repositorioContratos, reloj })
  };
  const dependenciasInvitaciones = {
    repositorio: repositorioInvitaciones,
    generadorTokens,
    servicioCorreo,
    integracionOutbox,
    reloj
  };
  const casosInvitaciones = {
    crear: new CrearInvitacion(dependenciasInvitaciones),
    consultar: new ConsultarInvitaciones(repositorioInvitaciones),
    aceptar: new AceptarInvitacion(dependenciasInvitaciones),
    rechazar: new RechazarInvitacion(dependenciasInvitaciones),
    cancelar: new CancelarInvitacion({ repositorio: repositorioInvitaciones, reloj }),
    reenviar: new ReenviarInvitacion(dependenciasInvitaciones)
  };

  return {
    middlewareAutenticacion: crearAutenticar({ verificador, repositorioUsuarios }),
    middlewareIdentidadAuth0: crearVerificarTokenAuth0({ verificador }),
    controladores: {
      usuarios: crearControladorUsuarios({
        registrar: new RegistrarUsuarioAutenticado(repositorioUsuarios),
        actualizarPerfil: new ActualizarPerfilUsuario(repositorioUsuarios)
      }),
      propiedades: crearControladorPropiedades(new GestionarPropiedades(repositorioPropiedades)),
      invitaciones: crearControladorInvitaciones(casosInvitaciones),
      contratos: crearControladorContratos(casosContratos)
    }
  };
}
