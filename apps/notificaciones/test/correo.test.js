import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { CompactEncrypt } from 'jose';
import { notificationEmailDeliveredV1Schema, notificationEmailFailedV1Schema } from '@rentify/event-contracts';
import { ProcesarCorreoInvitacion } from '../src/aplicacion/casos-uso/ProcesarCorreoInvitacion.js';
import { CrearEventosResultadoCorreo } from '../src/aplicacion/servicios/CrearEventosResultadoCorreo.js';
import { ConstructorCorreoInvitacion } from '../src/infraestructura/correo/ConstructorCorreoInvitacion.js';
import { TransporteSMTP } from '../src/infraestructura/correo/TransporteSMTP.js';
import { DescifradorCredencialJWE } from '../src/infraestructura/seguridad/DescifradorCredencialJWE.js';
import { cargarConfiguracion } from '../src/composicion/configuracion.js';
import { ErrorPermanenteEvento, ErrorTransitorioEvento } from '../src/dominio/errores/ErroresProcesamiento.js';
import { eventoValido, loggerSilencioso } from './fixtures.js';

const clave = new Uint8Array(32).fill(7);
const claveB64 = Buffer.from(clave).toString('base64url');
async function jwe(token, kid = 'key-a', key = clave) {
  return new CompactEncrypt(new TextEncoder().encode(token)).setProtectedHeader({ alg: 'dir', enc: 'A256GCM', kid }).encrypt(key);
}
function eventoVigente() {
  const evento = structuredClone(eventoValido());
  evento.data.expiresAt = '2026-12-04T19:00:00.000Z';
  return evento;
}

test('descifra JWE estricto, admite rotación y rechaza kid desconocido o manipulación', async () => {
  const otraClave = new Uint8Array(32).fill(9);
  const descifrador = new DescifradorCredencialJWE({ claves: { 'key-a': claveB64, 'key-b': Buffer.from(otraClave).toString('base64url') } });
  const token = 't'.repeat(64);
  assert.equal(await descifrador.descifrar({ format: 'compact-jwe', keyId: 'key-a', value: await jwe(token) }), token);
  assert.equal(await descifrador.descifrar({ format: 'compact-jwe', keyId: 'key-b', value: await jwe(token, 'key-b', otraClave) }), token);
  const desconocido = await jwe(token, 'key-x', otraClave);
  await assert.rejects(descifrador.descifrar({ format: 'compact-jwe', keyId: 'key-x', value: desconocido }), (error) => error.codigo === 'JWE_CLAVE_DESCONOCIDA');
  const valido = await jwe(token);
  const partes = valido.split('.'); partes[3] = `${partes[3][0] === 'A' ? 'B' : 'A'}${partes[3].slice(1)}`;
  await assert.rejects(descifrador.descifrar({ format: 'compact-jwe', keyId: 'key-a', value: partes.join('.') }), ErrorPermanenteEvento);
});

test('construye HTML y texto seguros con enlace compatible y message-id determinista', () => {
  const constructor = new ConstructorCorreoInvitacion({ frontendUrl: 'https://app.rentify.test',
    origenesPermitidos: ['https://app.rentify.test'], remitente: 'Rentify <no-reply@rentify.test>' });
  const evento = eventoVigente();
  const mensaje = constructor.construir({ evento, token: 'abc&<token>'.padEnd(40, 'x'), ahora: new Date('2026-12-03T19:00:00Z') });
  assert.match(mensaje.text, /\/invitaciones\?token=/);
  assert.match(mensaje.html, /abc%26%3Ctoken%3E/);
  assert.doesNotMatch(mensaje.html, /abc&<token>/);
  assert.equal(mensaje.messageId, `<${evento.eventId}@notifications.rentify.local>`);
  assert.equal(mensaje.disableFileAccess, true);
});

test('rechaza invitaciones expiradas, orígenes no permitidos y remitentes con CRLF', () => {
  assert.throws(() => new ConstructorCorreoInvitacion({ frontendUrl: 'https://evil.test', origenesPermitidos: ['https://app.rentify.test'], remitente: 'ok@test' }));
  assert.throws(() => new ConstructorCorreoInvitacion({ frontendUrl: 'https://app.rentify.test', origenesPermitidos: ['https://app.rentify.test'], remitente: 'ok@test\r\nBcc:x@test' }));
  const constructor = new ConstructorCorreoInvitacion({ frontendUrl: 'https://app.rentify.test', origenesPermitidos: ['https://app.rentify.test'], remitente: 'ok@test' });
  assert.throws(() => constructor.construir({ evento: eventoVigente(), token: 'x'.repeat(40), ahora: new Date('2027-01-01') }), ErrorPermanenteEvento);
  const plantillaFutura = eventoVigente(); plantillaFutura.data.template.version = 2;
  assert.throws(() => constructor.construir({ evento: plantillaFutura, token: 'x'.repeat(40), ahora: new Date('2026-12-03') }), (error) => error.codigo === 'PLANTILLA_NO_COMPATIBLE');
});

test('clasifica respuestas SMTP sin exponer el error del proveedor', async () => {
  const permanente = new TransporteSMTP({ configuracion: {}, transport: { sendMail: async () => { const e = new Error('destinatario secreto'); e.responseCode = 550; throw e; } } });
  await assert.rejects(permanente.enviar({}), (error) => error instanceof ErrorPermanenteEvento && error.message === 'SMTP_RECHAZO_PERMANENTE');
  const transitorio = new TransporteSMTP({ configuracion: {}, transport: { sendMail: async () => { const e = new Error('host secreto'); e.code = 'ETIMEDOUT'; throw e; } } });
  await assert.rejects(transitorio.enviar({}), (error) => error instanceof ErrorTransitorioEvento && error.message === 'SMTP_NO_DISPONIBLE');
  const rechazado = new TransporteSMTP({ configuracion: {}, transport: { sendMail: async () => ({ messageId: 'smtp-x', rejected: ['synthetic@example.com'] }) } });
  await assert.rejects(rechazado.enviar({}), (error) => error.codigo === 'SMTP_RECHAZO_PERMANENTE');
});

test('demo y preparado nunca llaman al transporte SMTP', async () => {
  let descifrados = 0; let envios = 0; let preparados = 0;
  const demo = new ProcesarCorreoInvitacion({ modo: 'demo', descifrador: { descifrar: async () => { descifrados++; } }, logger: loggerSilencioso });
  await demo.ejecutar(eventoVigente());
  assert.equal(descifrados, 0);
  const preparado = new ProcesarCorreoInvitacion({ modo: 'smtp-prepared', descifrador: { descifrar: async () => 'x'.repeat(40) },
    constructorMensaje: { construir: () => ({}) }, transporte: { enviar: async () => { envios++; } },
    registro: { preparar: async () => { preparados++; return { estado: 'PREPARADO' }; } } });
  assert.equal((await preparado.ejecutar(eventoVigente())).estado, 'preparado');
  assert.equal(envios, 0); assert.equal(preparados, 1);
});

test('una aceptación SMTP sin confirmación durable queda ambigua y no se reenvía', async () => {
  let envios = 0; let primera = true; const entregaId = randomUUID();
  const registro = {
    preparar: async () => ({ estado: 'PREPARADO' }),
    iniciarIntento: async () => primera
      ? { id: entregaId, destinatario: eventoVigente().data.recipient.email, estado: 'ENVIANDO', intentos: 1 }
      : { id: entregaId, destinatario: eventoVigente().data.recipient.email, estado: 'AMBIGUO', intentos: 1 },
    marcarEntregado: async () => { primera = false; throw new Error('base no disponible'); }
  };
  const procesador = new ProcesarCorreoInvitacion({ modo: 'smtp-enabled', descifrador: { descifrar: async () => 'x'.repeat(40) },
    constructorMensaje: { construir: () => ({}) }, transporte: { enviar: async () => { envios++; return { providerMessageId: 'smtp-1' }; } },
    registro, eventosResultado: new CrearEventosResultadoCorreo(),
    reloj: () => new Date('2026-12-03T19:00:00Z'), generarId: randomUUID });
  await assert.rejects(procesador.ejecutar(eventoVigente()), ErrorTransitorioEvento);
  assert.equal((await procesador.ejecutar(eventoVigente())).estado, 'ambiguo');
  assert.equal(envios, 1);
});

test('el modo real exige doble activación y host; demo queda apagado por defecto', () => {
  assert.equal(cargarConfiguracion({}).correo.modo, 'demo');
  assert.throws(() => cargarConfiguracion({ NOTIFICATIONS_EMAIL_MODE: 'smtp-enabled' }));
  assert.throws(() => cargarConfiguracion({ NOTIFICATIONS_EMAIL_MODE: 'smtp-enabled', NOTIFICATIONS_SMTP_REAL_ENABLED: 'true', NOTIFICATIONS_JWE_KEYRING_JSON: JSON.stringify({ 'key-a': claveB64 }) }));
});

test('construye contratos de resultado solo a partir de estados persistidos', () => {
  const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const fabrica = new CrearEventosResultadoCorreo({ generarId: () => ids.shift() });
  const solicitud = eventoVigente();
  const base = { id: randomUUID(), destinatario: solicitud.data.recipient.email, intentos: 2 };
  const fecha = new Date('2026-12-03T19:05:00.000Z');
  const entregado = fabrica.entregado({ solicitud, entrega: { ...base, estado: 'ENTREGADO', providerMessageId: 'smtp-123' }, fecha });
  const fallido = fabrica.fallido({ solicitud, entrega: { ...base, estado: 'FALLIDO', retryable: false, ultimoError: 'SMTP_RECHAZO_PERMANENTE' }, fecha });
  assert.equal(notificationEmailDeliveredV1Schema.safeParse(entregado).success, true);
  assert.equal(notificationEmailFailedV1Schema.safeParse(fallido).success, true);
});
