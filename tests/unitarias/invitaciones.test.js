import test from 'node:test';
import assert from 'node:assert/strict';
import { AceptarInvitacion } from '../../src/aplicacion/casos-uso/AceptarInvitacion.js';
import { CancelarInvitacion } from '../../src/aplicacion/casos-uso/CancelarInvitacion.js';
import { CrearInvitacion } from '../../src/aplicacion/casos-uso/CrearInvitacion.js';
import { RechazarInvitacion } from '../../src/aplicacion/casos-uso/RechazarInvitacion.js';
import { ReenviarInvitacion } from '../../src/aplicacion/casos-uso/ReenviarInvitacion.js';
import { InvitacionArrendamiento } from '../../src/dominio/entidades/InvitacionArrendamiento.js';
import { ErrorDominio } from '../../src/dominio/errores/ErrorDominio.js';
import { CorreoInvitacionesSMTP } from '../../src/infraestructura/correo/CorreoInvitacionesSMTP.js';

const AHORA = new Date('2026-11-04T15:00:00.000Z');
const ARRENDADOR = '00000000-0000-4000-8000-000000000001';
const ARRENDATARIO = '00000000-0000-4000-8000-000000000002';
const UNIDAD = '10000000-0000-4000-8000-000000000001';
const TOKEN_1 = 'a'.repeat(43);
const TOKEN_2 = 'b'.repeat(43);
const datos = {
  unidadId: UNIDAD,
  nombreDestinatario: 'Luis',
  apellidoDestinatario: 'Ejemplo',
  correo: 'luis@example.com',
  celular: '+593999999999'
};

const clonar = (invitacion) => new InvitacionArrendamiento({ ...invitacion });

class RepositorioMemoria {
  constructor({ propia = true, contratos = false } = {}) {
    this.propia = propia;
    this.contratos = contratos;
    this.invitaciones = [];
    this.contratoActivado = false;
  }

  async crearReservando(invitacion) {
    if (!this.propia) throw new ErrorDominio('UNIDAD_NO_ENCONTRADA', 'La unidad no pertenece al arrendador.');
    if (this.contratos) throw new ErrorDominio('UNIDAD_CON_CONTRATO_VIGENTE', 'Existe un contrato incompatible.');
    if (this.invitaciones.some((item) => item.unidadId === invitacion.unidadId && item.estado === 'PENDIENTE')) {
      throw new ErrorDominio('INVITACION_DUPLICADA', 'Ya existe una invitación pendiente.');
    }
    const guardada = clonar({ ...invitacion, id: `00000000-0000-4000-8000-${String(this.invitaciones.length + 10).padStart(12, '0')}`, creadoEn: AHORA });
    this.invitaciones.push(guardada);
    return clonar(guardada);
  }

  async registrarResultadoEnvio(id, resultado, ahora) {
    const item = this.invitaciones.find((actual) => actual.id === id);
    item.intentosEnvio += 1;
    item.estadoEnvio = resultado.exito ? 'ENVIADO' : 'FALLIDO';
    item.ultimoIntentoEnvio = ahora;
    item.errorUltimoEnvio = resultado.error ?? null;
    return clonar(item);
  }

  async buscarPorHashToken(hashToken) {
    const item = this.invitaciones.find((actual) => actual.hashToken === hashToken);
    return item ? clonar(item) : null;
  }

  async buscarPropia(id, arrendadorId) {
    const item = this.invitaciones.find((actual) => actual.id === id && actual.arrendadorId === arrendadorId);
    return item ? clonar(item) : null;
  }

  async finalizarPendiente(invitacion) {
    const indice = this.invitaciones.findIndex((actual) => actual.id === invitacion.id && actual.estado === 'PENDIENTE');
    if (indice < 0) return null;
    this.invitaciones[indice] = clonar(invitacion);
    return clonar(this.invitaciones[indice]);
  }

  async expirarPendiente(id) {
    const item = this.invitaciones.find((actual) => actual.id === id && actual.estado === 'PENDIENTE');
    if (item) item.estado = 'EXPIRADA';
  }

  async renovarTokenPendiente(invitacion) {
    const indice = this.invitaciones.findIndex((actual) => actual.id === invitacion.id && actual.estado === 'PENDIENTE');
    if (indice < 0) return null;
    this.invitaciones[indice] = clonar(invitacion);
    return clonar(this.invitaciones[indice]);
  }
}

class GeneradorDeterminista {
  constructor(tokens = [TOKEN_1, TOKEN_2]) { this.tokens = [...tokens]; }
  generar() { const token = this.tokens.shift(); return { token, hash: this.hashear(token) }; }
  hashear(token) { return `hash:${token}`; }
}

const correoExitoso = (capturas = []) => ({ enviarInvitacion: async (mensaje) => { capturas.push(mensaje); } });
const identidad = { usuarioId: ARRENDATARIO, correo: 'luis@example.com', correoVerificado: true };

async function crear({ repositorio = new RepositorioMemoria(), correo = correoExitoso(), generador = new GeneradorDeterminista() } = {}) {
  const caso = new CrearInvitacion({ repositorio, generadorTokens: generador, servicioCorreo: correo, reloj: () => AHORA });
  return { resultado: await caso.ejecutar(datos, ARRENDADOR), repositorio, generador };
}

test('Arrendador crea invitación por 24 horas y se envía el token, no su hash', async () => {
  const capturas = [];
  const { resultado } = await crear({ correo: correoExitoso(capturas) });
  assert.equal(resultado.estado, 'PENDIENTE');
  assert.equal(resultado.estadoEnvio, 'ENVIADO');
  assert.equal(resultado.venceEn.toISOString(), '2026-11-05T15:00:00.000Z');
  assert.equal(capturas[0].token, TOKEN_1);
  assert.equal(resultado.hashToken, `hash:${TOKEN_1}`);
});

test('Propiedad ajena, contrato incompatible e invitación duplicada son rechazados', async () => {
  await assert.rejects(() => crear({ repositorio: new RepositorioMemoria({ propia: false }) }), { codigo: 'UNIDAD_NO_ENCONTRADA' });
  await assert.rejects(() => crear({ repositorio: new RepositorioMemoria({ contratos: true }) }), { codigo: 'UNIDAD_CON_CONTRATO_VIGENTE' });
  const repositorio = new RepositorioMemoria();
  await crear({ repositorio });
  await assert.rejects(() => crear({ repositorio }), { codigo: 'INVITACION_DUPLICADA' });
});

test('Dos creaciones simultáneas dejan una sola reserva vigente', async () => {
  const repositorio = new RepositorioMemoria();
  const resultados = await Promise.allSettled([crear({ repositorio }), crear({ repositorio })]);
  assert.equal(resultados.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(resultados.filter((item) => item.status === 'rejected')[0].reason.codigo, 'INVITACION_DUPLICADA');
  assert.equal(repositorio.invitaciones.length, 1);
});

test('Invitación vencida no puede aceptarse y queda expirada', async () => {
  const { repositorio } = await crear();
  const caso = new AceptarInvitacion({ repositorio, generadorTokens: new GeneradorDeterminista(), reloj: () => new Date('2026-11-05T15:00:00.000Z') });
  await assert.rejects(() => caso.ejecutar(TOKEN_1, identidad), { codigo: 'INVITACION_VENCIDA' });
  assert.equal(repositorio.invitaciones[0].estado, 'EXPIRADA');
});

test('Solo el destinatario con correo verificado puede aceptar', async () => {
  const { repositorio } = await crear();
  const caso = new AceptarInvitacion({ repositorio, generadorTokens: new GeneradorDeterminista(), reloj: () => AHORA });
  await assert.rejects(() => caso.ejecutar(TOKEN_1, { ...identidad, correo: 'otro@example.com' }), { codigo: 'DESTINATARIO_NO_AUTORIZADO' });
  await assert.rejects(() => caso.ejecutar(TOKEN_1, { ...identidad, correoVerificado: false }), { codigo: 'CORREO_NO_VERIFICADO' });
});

test('Aceptación es de un solo uso y no activa ni crea contratos', async () => {
  const { repositorio } = await crear();
  const caso = new AceptarInvitacion({ repositorio, generadorTokens: new GeneradorDeterminista(), reloj: () => AHORA });
  const aceptada = await caso.ejecutar(TOKEN_1, identidad);
  assert.equal(aceptada.estado, 'ACEPTADA');
  assert.equal(aceptada.destinatarioId, ARRENDATARIO);
  assert.equal(repositorio.contratoActivado, false);
  await assert.rejects(() => caso.ejecutar(TOKEN_1, identidad), { codigo: 'INVITACION_FINALIZADA' });
});

test('Destinatario puede rechazar y arrendador puede cancelar una invitación pendiente', async () => {
  const primera = await crear();
  const rechazar = new RechazarInvitacion({ repositorio: primera.repositorio, generadorTokens: new GeneradorDeterminista(), reloj: () => AHORA });
  assert.equal((await rechazar.ejecutar(TOKEN_1, identidad)).estado, 'RECHAZADA');

  const segunda = await crear();
  const cancelar = new CancelarInvitacion({ repositorio: segunda.repositorio, reloj: () => AHORA });
  assert.equal((await cancelar.ejecutar(segunda.resultado.id, ARRENDADOR)).estado, 'CANCELADA');
});

test('Reenvío renueva token y vencimiento e invalida el token anterior', async () => {
  const generador = new GeneradorDeterminista([TOKEN_1, TOKEN_2]);
  const creada = await crear({ generador });
  const nuevoAhora = new Date('2026-11-04T16:00:00.000Z');
  const reenviar = new ReenviarInvitacion({ repositorio: creada.repositorio, generadorTokens: generador, servicioCorreo: correoExitoso(), reloj: () => nuevoAhora });
  const renovada = await reenviar.ejecutar(creada.resultado.id, ARRENDADOR);
  assert.equal(renovada.hashToken, `hash:${TOKEN_2}`);
  assert.equal(renovada.venceEn.toISOString(), '2026-11-05T16:00:00.000Z');
  assert.equal(await creada.repositorio.buscarPorHashToken(`hash:${TOKEN_1}`), null);
});

test('Fallo de correo conserva la invitación pendiente y registra el intento fallido', async () => {
  const correo = { enviarInvitacion: async () => { throw new Error('SMTP no disponible'); } };
  const { resultado, repositorio } = await crear({ correo });
  assert.equal(resultado.estado, 'PENDIENTE');
  assert.equal(resultado.estadoEnvio, 'FALLIDO');
  assert.equal(resultado.intentosEnvio, 1);
  assert.equal(repositorio.invitaciones.length, 1);
});

test('Adaptador SMTP construye correo HTML sin persistir el token', async () => {
  const mensajes = [];
  const transportador = { sendMail: async (mensaje) => { mensajes.push(mensaje); return { messageId: 'smtp-1' }; } };
  const servicio = new CorreoInvitacionesSMTP({
    host: 'smtp.example.com',
    remitente: 'Rentify <no-reply@example.com>',
    urlBase: 'https://app.rentify.example',
    transportador
  });
  const invitacion = InvitacionArrendamiento.crear({ ...datos, arrendadorId: ARRENDADOR, hashToken: 'hash-seguro' }, AHORA);
  await servicio.enviarInvitacion({ invitacion, token: TOKEN_1 });
  assert.equal(mensajes[0].to, datos.correo);
  assert.match(mensajes[0].html, /Invitación a Rentify/);
  assert.match(mensajes[0].html, new RegExp(TOKEN_1));
  assert.doesNotMatch(JSON.stringify(invitacion), new RegExp(TOKEN_1));
});
