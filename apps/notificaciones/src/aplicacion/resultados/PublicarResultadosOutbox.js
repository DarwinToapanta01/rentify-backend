import { notificationEmailDeliveredV1Schema, notificationEmailFailedV1Schema, EVENT_NAMES } from '@rentify/event-contracts';

const CODIGOS_CONOCIDOS = new Set(['BROKER_NO_DISPONIBLE', 'CONFIRMACION_FALLIDA', 'CONEXION_CERRADA', 'MENSAJE_NO_ENRUTABLE']);

export function calcularBackoff(attempt, { baseMs, maxMs, random = Math.random }) {
  const exponencial = Math.min(maxMs, baseMs * (2 ** Math.max(0, attempt - 1)));
  return Math.round(exponencial * (0.8 + random() * 0.4));
}

function validarRegistro(registro) {
  const esquema = registro.nombreEvento === EVENT_NAMES.NOTIFICATION_EMAIL_DELIVERED
    ? notificationEmailDeliveredV1Schema
    : registro.nombreEvento === EVENT_NAMES.NOTIFICATION_EMAIL_FAILED
      ? notificationEmailFailedV1Schema
      : null;
  if (!esquema) throw new Error('EVENTO_RESULTADO_NO_SOPORTADO');
  const payload = esquema.parse(registro.payload);
  if (payload.eventId !== registro.id || payload.eventName !== registro.nombreEvento ||
      payload.schemaVersion !== registro.versionEsquema) throw new Error('EVENTO_OUTBOX_INCONSISTENTE');
  return payload;
}

export class PublicarResultadosOutbox {
  constructor({ repositorio, broker, config, publicadorId, reloj = () => new Date(), logger = console,
    esperar = esperarAbortable }) {
    Object.assign(this, { repositorio, broker, config, publicadorId, reloj, logger, esperar });
    this.deteniendo = false;
    this.ejecucion = null;
  }

  ejecutar() {
    if (!this.ejecucion) this.ejecucion = this.#ejecutarCiclo().finally(() => this.broker.cerrar());
    return this.ejecucion;
  }

  async ejecutarUnaVez() {
    const eventos = await this.repositorio.reclamarLote({
      publicadorId: this.publicadorId,
      tamano: this.config.tamanoLote,
      vencimientoReclamoSegundos: this.config.vencimientoReclamoSegundos
    });
    for (const evento of eventos) await this.#publicarUno(evento);
    return eventos.length;
  }

  async #ejecutarCiclo() {
    this.deteniendo = false;
    while (!this.deteniendo) {
      const cantidad = await this.ejecutarUnaVez();
      if (!cantidad) await this.esperar(this.config.intervaloMs, () => this.deteniendo);
    }
  }

  async #publicarUno(registro) {
    let payload;
    try {
      payload = validarRegistro(registro);
    } catch {
      await this.repositorio.marcarFallido(registro.id, this.publicadorId, 'EVENTO_OUTBOX_INVALIDO');
      this.logger.error('Resultado Outbox inválido marcado como fallido', { eventId: registro.id });
      return;
    }
    try {
      await this.broker.publicar({ id: registro.id, routingKey: registro.nombreEvento,
        payload, correlationId: registro.correlationId });
      await this.repositorio.marcarPublicado(registro.id, this.publicadorId, this.reloj());
      this.logger.info('Resultado Outbox publicado', { eventId: registro.id, eventName: registro.nombreEvento, attempt: registro.intentos });
    } catch (error) {
      const codigo = CODIGOS_CONOCIDOS.has(error?.codigo) ? error.codigo : 'ERROR_PUBLICACION_TRANSITORIO';
      if (registro.intentos >= this.config.maxIntentos) {
        await this.repositorio.marcarFallido(registro.id, this.publicadorId, codigo);
        this.logger.error('Resultado Outbox agotó sus intentos', { eventId: registro.id, code: codigo, attempt: registro.intentos });
        return;
      }
      const demora = calcularBackoff(registro.intentos, { baseMs: this.config.backoffBaseMs,
        maxMs: this.config.backoffMaxMs, random: this.config.random });
      await this.repositorio.reprogramar(registro.id, this.publicadorId, {
        proximaPublicacionEn: new Date(this.reloj().getTime() + demora), codigoError: codigo
      });
      this.logger.warn('Resultado Outbox reprogramado', { eventId: registro.id, code: codigo, attempt: registro.intentos, delayMs: demora });
    }
  }

  async detener() {
    this.deteniendo = true;
    if (this.ejecucion) await this.ejecucion;
    else await this.broker.cerrar();
  }
}

async function esperarAbortable(ms, estaDeteniendo) {
  const paso = Math.min(ms, 100);
  let transcurrido = 0;
  while (transcurrido < ms && !estaDeteniendo()) {
    await new Promise((resolve) => setTimeout(resolve, paso));
    transcurrido += paso;
  }
}
