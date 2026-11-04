import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

// Orquesta la transacción; no conoce Express ni Prisma.
export class AprobarPago {
  constructor(repositorioCuotas) { this.repositorioCuotas = repositorioCuotas; }
  async ejecutar({ cuotaId }) {
    const cuota = await this.repositorioCuotas.buscarPorId(cuotaId);
    if (!cuota) throw new ErrorDominio('CUOTA_NO_ENCONTRADA', 'No existe la cuota.');
    cuota.aprobarPago();
    await this.repositorioCuotas.guardar(cuota);
    return { cuotaId: cuota.id, estado: cuota.estado };
  }
}
