import { AceptarInvitacion } from '../../aplicacion/casos-uso/AceptarInvitacion.js';
import { CancelarInvitacion } from '../../aplicacion/casos-uso/CancelarInvitacion.js';
import { ConsultarInvitaciones } from '../../aplicacion/casos-uso/ConsultarInvitaciones.js';
import { CrearInvitacion } from '../../aplicacion/casos-uso/CrearInvitacion.js';
import { RechazarInvitacion } from '../../aplicacion/casos-uso/RechazarInvitacion.js';
import { ReenviarInvitacion } from '../../aplicacion/casos-uso/ReenviarInvitacion.js';
import { GeneradorTokensInvitacionSeguro } from '../../infraestructura/autenticacion/GeneradorTokensInvitacionSeguro.js';
import { crearServicioCorreoInvitaciones } from '../../infraestructura/correo/crearServicioCorreoInvitaciones.js';
import { obtenerPrisma } from '../../infraestructura/persistencia/clientePrisma.js';
import { RepositorioInvitacionesPrisma } from '../../infraestructura/repositorios/RepositorioInvitacionesPrisma.js';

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
    correo: desarrollo ? req.usuario.correo : req.autenticacion?.email,
    correoVerificado: desarrollo ? true : req.autenticacion?.email_verified === true
  };
}

function crearDependencias() {
  const repositorio = new RepositorioInvitacionesPrisma(obtenerPrisma());
  const generadorTokens = new GeneradorTokensInvitacionSeguro();
  const servicioCorreo = crearServicioCorreoInvitaciones();
  return { repositorio, generadorTokens, servicioCorreo };
}

export function crearControladorInvitaciones(fabricaDependencias = crearDependencias) {
  return {
    crear: accion(async (req, res) => {
      const dependencias = fabricaDependencias();
      const resultado = await new CrearInvitacion(dependencias).ejecutar(req.datosValidados.body, req.usuario.id);
      return res.status(201).json({ exito: true, datos: serializar(resultado) });
    }),
    listarArrendador: accion(async (req, res) => {
      const { repositorio } = fabricaDependencias();
      const resultado = await new ConsultarInvitaciones(repositorio).porArrendador(req.usuario.id);
      return res.json({ exito: true, datos: resultado.map(serializar) });
    }),
    listarArrendatario: accion(async (req, res) => {
      const { repositorio } = fabricaDependencias();
      const resultado = await new ConsultarInvitaciones(repositorio).porArrendatario(identidadDestinatario(req));
      return res.json({ exito: true, datos: resultado.map(serializar) });
    }),
    aceptar: accion(async (req, res) => {
      const dependencias = fabricaDependencias();
      const resultado = await new AceptarInvitacion(dependencias).ejecutar(req.datosValidados.body.token, identidadDestinatario(req));
      return res.json({ exito: true, datos: serializar(resultado) });
    }),
    rechazar: accion(async (req, res) => {
      const dependencias = fabricaDependencias();
      const resultado = await new RechazarInvitacion(dependencias).ejecutar(req.datosValidados.body.token, identidadDestinatario(req));
      return res.json({ exito: true, datos: serializar(resultado) });
    }),
    cancelar: accion(async (req, res) => {
      const { repositorio } = fabricaDependencias();
      const resultado = await new CancelarInvitacion({ repositorio }).ejecutar(req.params.id, req.usuario.id);
      return res.json({ exito: true, datos: serializar(resultado) });
    }),
    reenviar: accion(async (req, res) => {
      const dependencias = fabricaDependencias();
      const resultado = await new ReenviarInvitacion(dependencias).ejecutar(req.params.id, req.usuario.id);
      return res.json({ exito: true, datos: serializar(resultado) });
    })
  };
}

export const controladorInvitaciones = crearControladorInvitaciones();
