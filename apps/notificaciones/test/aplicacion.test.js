import assert from 'node:assert/strict';
import test from 'node:test';
import { invitationEmailRequestedV1Schema } from '@rentify/event-contracts';
import { ProcesarSolicitudCorreo } from '../src/aplicacion/casos-uso/ProcesarSolicitudCorreo.js';
import { ErrorPermanenteEvento, ErrorTransitorioEvento } from '../src/dominio/errores/ErroresProcesamiento.js';
import { eventoValido, loggerSilencioso } from './fixtures.js';

function crearProcesador(inbox, overrides = {}) {
  return new ProcesarSolicitudCorreo({
    inbox,
    duracionReclamoMs: 1000,
    logger: loggerSilencioso,
    reloj: () => new Date('2026-12-03T19:00:00.000Z'),
    generarId: () => 'claim-sintetico',
    esperar: async () => {},
    ...overrides
  });
}

function inboxAdquirida(overrides = {}) {
  return {
    reclamar: async () => ({ estado: 'adquirido', intentos: 1 }),
    marcarProcesado: async () => {},
    marcarFallido: async () => {},
    ...overrides
  };
}

test('es compatible con el contrato compartido email-requested v1', () => {
  assert.equal(invitationEmailRequestedV1Schema.safeParse(eventoValido()).success, true);
});

test('persiste la reclamación y finaliza antes de confirmar el procesamiento', async () => {
  const llamadas = [];
  const inbox = inboxAdquirida({
    reclamar: async (evento) => { llamadas.push(['reclamar', evento.eventId]); return { estado: 'adquirido', intentos: 1 }; },
    marcarProcesado: async (eventId) => { llamadas.push(['procesado', eventId]); }
  });
  const resultado = await crearProcesador(inbox).ejecutar(eventoValido());
  assert.equal(resultado.estado, 'procesado');
  assert.deepEqual(llamadas.map(([accion]) => accion), ['reclamar', 'procesado']);
});

test('reconoce como duplicado un evento procesado incluso con otro procesador', async () => {
  const inboxPersistente = inboxAdquirida({ reclamar: async () => ({ estado: 'duplicado' }) });
  const primerProceso = crearProcesador(inboxPersistente);
  const procesoTrasReinicio = crearProcesador(inboxPersistente, { generarId: () => 'claim-tras-reinicio' });
  assert.equal((await primerProceso.ejecutar(eventoValido())).estado, 'duplicado');
  assert.equal((await procesoTrasReinicio.ejecutar(eventoValido())).estado, 'duplicado');
});

test('rechaza eventos inválidos antes de tocar la Inbox', async () => {
  let reclamaciones = 0;
  const inbox = inboxAdquirida({ reclamar: async () => { reclamaciones += 1; } });
  const invalido = eventoValido();
  invalido.data.encryptedCredential.value = 'token-no-cifrado';
  await assert.rejects(crearProcesador(inbox).ejecutar(invalido), ErrorPermanenteEvento);
  assert.equal(reclamaciones, 0);
});

test('clasifica un fallo anterior a la persistencia como transitorio', async () => {
  const inbox = inboxAdquirida({ reclamar: async () => { throw new Error('postgres no disponible'); } });
  await assert.rejects(crearProcesador(inbox).ejecutar(eventoValido()), ErrorTransitorioEvento);
});

test('marca fallido cuando falla la finalización posterior a persistir', async () => {
  let codigo;
  const inbox = inboxAdquirida({
    marcarProcesado: async () => { throw new Error('fallo posterior'); },
    marcarFallido: async (_id, _claim, valor) => { codigo = valor; }
  });
  await assert.rejects(crearProcesador(inbox).ejecutar(eventoValido()), ErrorTransitorioEvento);
  assert.equal(codigo, 'PROCESAMIENTO_DEMOSTRACION_FALLIDO');
});

test('espera una reclamación concurrente y luego reconoce el duplicado', async () => {
  let intentos = 0;
  let esperas = 0;
  const inbox = inboxAdquirida({
    reclamar: async () => {
      intentos += 1;
      return intentos === 1
        ? { estado: 'ocupado', reclamadoHasta: new Date('2026-12-03T19:00:00.100Z') }
        : { estado: 'duplicado' };
    }
  });
  const resultado = await crearProcesador(inbox, { esperar: async () => { esperas += 1; } }).ejecutar(eventoValido());
  assert.equal(resultado.estado, 'duplicado');
  assert.equal(esperas, 1);
});
