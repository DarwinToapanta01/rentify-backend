import { RegistroOutbox } from '../../aplicacion/puertos/RegistroOutbox.js';
import { validarEventoOutbox } from '../../aplicacion/outbox/contratosOutbox.js';

export class RegistroOutboxPrisma extends RegistroOutbox {
  constructor(prisma) {
    super();
    this.prisma = prisma;
  }

  async registrar(evento, { cliente = this.prisma } = {}) {
    const validado = validarEventoOutbox(evento);
    return cliente.eventoOutbox.create({
      data: {
        id: validado.eventId,
        nombreEvento: validado.eventName,
        versionEsquema: validado.schemaVersion,
        agregadoId: validado.aggregateId,
        versionAgregado: validado.aggregateVersion,
        correlationId: validado.correlationId,
        payload: validado
      }
    });
  }
}
