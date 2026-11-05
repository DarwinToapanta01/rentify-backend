import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { Dinero } from '../../dominio/objetos-valor/Dinero.js';
import { CalculadorLiquidacionGarantia } from '../../dominio/servicios/CalculadorLiquidacionGarantia.js';

const dinero = (valor) => Dinero.desdeDolares(String(valor));

export class GestionarLiquidacionGarantia {
  constructor({ repositorio, reloj = () => new Date() }) {
    this.repositorio = repositorio;
    this.reloj = reloj;
  }

  async registrarCargo(contratoId, arrendadorId, datos) {
    const contrato = await this.repositorio.buscarContratoArrendador(contratoId, arrendadorId);
    if (!contrato || !['ACTIVO', 'FINALIZADO'].includes(contrato.estado)) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no disponible para cargos.');
    if (contrato.garantia?.liquidacion) throw new ErrorDominio('GARANTIA_YA_LIQUIDADA', 'La garantía ya fue liquidada.');
    return this.repositorio.crearCargo({ contratoId, descripcion: datos.descripcion.trim(), importe: dinero(datos.importe) }, arrendadorId);
  }

  aprobarCargo(id, arrendadorId) {
    return this.repositorio.aprobarCargo(id, arrendadorId, this.reloj());
  }

  async liquidar(contratoId, arrendadorId) {
    return this.repositorio.liquidarGarantiaAtomica({
      contratoId,
      arrendadorId,
      ahora: this.reloj(),
      calcular: ({ garantiaRecibida, cargos }) => CalculadorLiquidacionGarantia.calcular(
        dinero(garantiaRecibida),
        cargos.map((cargo) => ({ importe: dinero(cargo.importe), aprobado: cargo.estado === 'APROBADO' }))
      )
    });
  }
}
