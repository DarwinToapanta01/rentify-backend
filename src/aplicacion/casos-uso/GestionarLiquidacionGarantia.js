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
    const contrato = await this.repositorio.buscarContratoArrendador(contratoId, arrendadorId);
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    if (contrato.estado !== 'FINALIZADO') throw new ErrorDominio('CONTRATO_NO_FINALIZADO', 'Debe finalizar el contrato antes de liquidar.');
    if (!contrato.garantia?.confirmadoEn) throw new ErrorDominio('GARANTIA_NO_CONFIRMADA', 'La garantía no está confirmada.');
    const cargos = await this.repositorio.listarCargosLiquidables(contratoId);
    const resultado = CalculadorLiquidacionGarantia.calcular(dinero(contrato.garantia.importeRecibido), cargos.map((cargo) => ({ importe: dinero(cargo.importe), aprobado: cargo.estado === 'APROBADO' })));
    return this.repositorio.liquidarGarantia(contratoId, resultado, this.reloj());
  }
}
