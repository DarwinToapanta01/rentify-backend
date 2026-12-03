import { RegistroEventosProcesados } from '../../aplicacion/puertos/RegistroEventosProcesados.js';

// Protección provisional para la demostración. Se pierde al reiniciar y no reemplaza una Inbox persistente.
export class RegistroProcesadosMemoria extends RegistroEventosProcesados {
  constructor({ capacidad = 10_000 } = {}) {
    super();
    this.capacidad = capacidad;
    this.identificadores = new Map();
  }

  contiene(deliveryId) {
    return this.identificadores.has(deliveryId);
  }

  agregar(deliveryId) {
    this.identificadores.set(deliveryId, true);
    if (this.identificadores.size > this.capacidad) {
      this.identificadores.delete(this.identificadores.keys().next().value);
    }
  }
}
