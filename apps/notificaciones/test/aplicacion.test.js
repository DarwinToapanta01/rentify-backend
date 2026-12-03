import assert from 'node:assert/strict';
import test from 'node:test';
import { invitationEmailRequestedV1Schema } from '@rentify/event-contracts';
import { ProcesarSolicitudCorreo } from '../src/aplicacion/casos-uso/ProcesarSolicitudCorreo.js';
import { ErrorPermanenteEvento } from '../src/dominio/errores/ErroresProcesamiento.js';
import { RegistroProcesadosMemoria } from '../src/infraestructura/deduplicacion/RegistroProcesadosMemoria.js';
import { eventoValido, loggerSilencioso } from './fixtures.js';

test('es compatible con el contrato compartido email-requested v1', () => {
  assert.equal(invitationEmailRequestedV1Schema.safeParse(eventoValido()).success, true);
});

test('valida y procesa una solicitud sintética sin enviar correo', async () => {
  const procesador = new ProcesarSolicitudCorreo({
    registroProcesados: new RegistroProcesadosMemoria(),
    logger: loggerSilencioso
  });
  assert.deepEqual(await procesador.ejecutar(eventoValido()), {
    estado: 'procesado',
    deliveryId: eventoValido().deliveryId
  });
});

test('rechaza eventos inválidos como errores permanentes', async () => {
  const procesador = new ProcesarSolicitudCorreo({
    registroProcesados: new RegistroProcesadosMemoria(),
    logger: loggerSilencioso
  });
  const invalido = eventoValido();
  invalido.data.encryptedCredential.value = 'token-no-cifrado';
  await assert.rejects(procesador.ejecutar(invalido), ErrorPermanenteEvento);
});

test('deduplica por deliveryId dentro del proceso actual', async () => {
  const procesador = new ProcesarSolicitudCorreo({
    registroProcesados: new RegistroProcesadosMemoria(),
    logger: loggerSilencioso
  });
  await procesador.ejecutar(eventoValido());
  assert.equal((await procesador.ejecutar(eventoValido())).estado, 'duplicado');
});
