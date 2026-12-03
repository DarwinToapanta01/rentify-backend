export class RegistroOutbox {
  async registrar(_evento, { cliente } = {}) {
    void cliente;
    throw new Error('RegistroOutbox.registrar no implementado');
  }
}
