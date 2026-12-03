import assert from 'node:assert/strict';
import test from 'node:test';
import { compactDecrypt } from 'jose';
import { invitationEmailRequestedV1Schema } from '@rentify/event-contracts';
import { IntegracionOutboxInvitaciones } from '../../src/aplicacion/outbox/IntegracionOutboxInvitaciones.js';
import {
  crearIntegracionOutboxInvitaciones,
  estaHabilitadaIntegracionOutboxInvitaciones
} from '../../src/composicion/crearIntegracionOutboxInvitaciones.js';
import { InvitacionArrendamiento } from '../../src/dominio/entidades/InvitacionArrendamiento.js';
import { CifradorCredencialInvitacionJWE } from '../../src/infraestructura/seguridad/CifradorCredencialInvitacionJWE.js';
import { ProcesarSolicitudCorreo } from '../../apps/notificaciones/src/aplicacion/casos-uso/ProcesarSolicitudCorreo.js';
import { CrearInvitacion } from '../../src/aplicacion/casos-uso/CrearInvitacion.js';

const TOKEN = 't'.repeat(43);
const CLAVE = Buffer.alloc(32, 7);
const CLAVE_BASE64URL = CLAVE.toString('base64url');
const AHORA = new Date('2026-12-03T19:00:00.000Z');
const IDS = [
  '0f69beba-5f88-47ba-a0e4-547e10e6aba2',
  'b8776a76-96cc-40b6-9198-cbfe3918dc35',
  'c949b1d8-7d4e-43a7-a2fb-f545aef3baf7'
];

function invitacion() {
  return InvitacionArrendamiento.crear({
    id: '673d37d5-7498-4662-8ef6-212d74723e85',
    unidadId: '173d37d5-7498-4662-8ef6-212d74723e85',
    arrendadorId: '273d37d5-7498-4662-8ef6-212d74723e85',
    nombreDestinatario: 'Destino',
    apellidoDestinatario: 'Sintético',
    correo: 'synthetic@example.com',
    hashToken: 'hash-sintetico'
  }, AHORA);
}

async function ejecutarCreacion({ integracionOutbox = null } = {}) {
  let correos = 0;
  let callbackRecibido;
  const tx = { tipo: 'tx-sintetica' };
  const repositorio = {
    async crearReservando(entidad, _ahora, { despuesDeCrear } = {}) {
      callbackRecibido = despuesDeCrear;
      entidad.id = '673d37d5-7498-4662-8ef6-212d74723e85';
      if (despuesDeCrear) await despuesDeCrear(entidad, tx);
      return entidad;
    },
    async registrarResultadoEnvio(_id, _resultado, _ahora) { return invitacion(); }
  };
  const caso = new CrearInvitacion({
    repositorio,
    generadorTokens: { generar: () => ({ token: TOKEN, hash: 'hash-sintetico' }) },
    servicioCorreo: { enviarInvitacion: async () => { correos += 1; } },
    integracionOutbox,
    reloj: () => AHORA
  });
  await caso.ejecutar({
    unidadId: '173d37d5-7498-4662-8ef6-212d74723e85',
    nombreDestinatario: 'Destino', apellidoDestinatario: 'Sintético', correo: 'synthetic@example.com'
  }, '273d37d5-7498-4662-8ef6-212d74723e85');
  return { correos, callbackRecibido, tx };
}

test('la feature flag permanece desactivada por defecto y no exige claves', () => {
  assert.equal(estaHabilitadaIntegracionOutboxInvitaciones({}), false);
  assert.equal(crearIntegracionOutboxInvitaciones({ prisma: {}, env: {} }), null);
});

test('flag apagada mantiene SMTP y no entrega callback Outbox al repositorio', async () => {
  const resultado = await ejecutarCreacion();
  assert.equal(resultado.callbackRecibido, undefined);
  assert.equal(resultado.correos, 1);
});

test('modo sombra usa el cliente transaccional y conserva un único SMTP', async () => {
  const registros = [];
  const resultado = await ejecutarCreacion({
    integracionOutbox: { registrarSolicitudCorreo: async (argumentos) => { registros.push(argumentos); } }
  });
  assert.equal(registros.length, 1);
  assert.equal(registros[0].cliente, resultado.tx);
  assert.equal(registros[0].token, TOKEN);
  assert.equal(resultado.correos, 1);
});

test('la flag habilitada rechaza claves JWE ausentes o incompatibles', () => {
  assert.throws(() => crearIntegracionOutboxInvitaciones({
    prisma: {},
    env: { INVITATIONS_OUTBOX_SHADOW_ENABLED: 'true' }
  }), /CONFIGURACION_JWE_CLAVE_INVALIDA/);
  assert.throws(
    () => estaHabilitadaIntegracionOutboxInvitaciones({ INVITATIONS_OUTBOX_SHADOW_ENABLED: 'yes' }),
    /DEBE_SER_BOOLEANO/
  );
});

test('cifra el token como JWE compacto A256GCM con keyId de rotación', async () => {
  const cifrador = new CifradorCredencialInvitacionJWE({ claveBase64Url: CLAVE_BASE64URL, keyId: 'synthetic-key-1' });
  const credencial = await cifrador.cifrar(TOKEN);
  assert.equal(credencial.format, 'compact-jwe');
  assert.equal(credencial.value.split('.').length, 5);
  assert.doesNotMatch(credencial.value, new RegExp(TOKEN));
  const descifrada = await compactDecrypt(credencial.value, new Uint8Array(CLAVE));
  assert.equal(new TextDecoder().decode(descifrada.plaintext), TOKEN);
  assert.deepEqual(descifrada.protectedHeader, { alg: 'dir', enc: 'A256GCM', kid: 'synthetic-key-1' });
});

test('construye exclusivamente el contrato v1 y escribe usando el cliente transaccional', async () => {
  const tx = { nombre: 'tx-sintetico' };
  let escritura;
  const ids = [...IDS];
  const integracion = new IntegracionOutboxInvitaciones({
    registroOutbox: { registrar: async (evento, opciones) => { escritura = { evento, opciones }; } },
    cifrador: new CifradorCredencialInvitacionJWE({ claveBase64Url: CLAVE_BASE64URL, keyId: 'synthetic-key-1' }),
    generarId: () => ids.shift()
  });
  const evento = await integracion.registrarSolicitudCorreo({ invitacion: invitacion(), token: TOKEN, ahora: AHORA, cliente: tx });
  assert.equal(invitationEmailRequestedV1Schema.safeParse(evento).success, true);
  assert.equal(escritura.opciones.cliente, tx);
  assert.equal(JSON.stringify(evento).includes(TOKEN), false);
  assert.equal(evento.aggregateId, invitacion().id);
});

test('ningún log contiene el token ni el JWE completo', async () => {
  const capturas = [];
  const originalInfo = console.info;
  const originalError = console.error;
  console.info = (...args) => capturas.push(args);
  console.error = (...args) => capturas.push(args);
  try {
    const ids = [...IDS];
    const integracion = new IntegracionOutboxInvitaciones({
      registroOutbox: { registrar: async () => {} },
      cifrador: new CifradorCredencialInvitacionJWE({ claveBase64Url: CLAVE_BASE64URL, keyId: 'synthetic-key-1' }),
      generarId: () => ids.shift()
    });
    const evento = await integracion.registrarSolicitudCorreo({ invitacion: invitacion(), token: TOKEN, ahora: AHORA, cliente: {} });
    const logs = JSON.stringify(capturas);
    assert.equal(logs.includes(TOKEN), false);
    assert.equal(logs.includes(evento.data.encryptedCredential.value), false);
  } finally {
    console.info = originalInfo;
    console.error = originalError;
  }
});

test('el contrato producido llega al caso de uso Inbox y un reenvío se deduplica', async () => {
  let eventoPublicado;
  const ids = [...IDS];
  const integracion = new IntegracionOutboxInvitaciones({
    registroOutbox: { registrar: async (evento) => { eventoPublicado = evento; } },
    cifrador: new CifradorCredencialInvitacionJWE({ claveBase64Url: CLAVE_BASE64URL, keyId: 'synthetic-key-1' }),
    generarId: () => ids.shift()
  });
  await integracion.registrarSolicitudCorreo({ invitacion: invitacion(), token: TOKEN, ahora: AHORA, cliente: {} });

  let procesado = false;
  const inbox = {
    reclamar: async () => procesado ? { estado: 'duplicado' } : { estado: 'adquirido', intentos: 1 },
    marcarProcesado: async () => { procesado = true; },
    marcarFallido: async () => {}
  };
  const consumidor = new ProcesarSolicitudCorreo({
    inbox,
    duracionReclamoMs: 1000,
    logger: { info() {}, warn() {}, error() {} },
    reloj: () => AHORA,
    generarId: () => 'claim-sintetico'
  });
  assert.equal((await consumidor.ejecutar(eventoPublicado)).estado, 'procesado');
  assert.equal((await consumidor.ejecutar(eventoPublicado)).estado, 'duplicado');
});
