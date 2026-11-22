import { ContratoArrendamiento } from '../../dominio/entidades/ContratoArrendamiento.js';
import { GarantiaArrendamiento } from '../../dominio/entidades/GarantiaArrendamiento.js';
import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { Dinero } from '../../dominio/objetos-valor/Dinero.js';

const fechaISO = (fecha) => new Date(fecha).toISOString().slice(0, 10);
const dinero = (valor) => Dinero.desdeDolares(String(valor));

export function mapearContrato(datos) {
  return new ContratoArrendamiento({
    ...datos,
    inicio: fechaISO(datos.inicio),
    fin: fechaISO(datos.fin),
    canonMensual: dinero(datos.canonMensual),
    montoGarantia: dinero(datos.montoGarantia)
  });
}

export class GestionarContratos {
  constructor({ repositorio, reloj = () => new Date() }) {
    this.repositorio = repositorio;
    this.reloj = reloj;
  }

  async crear(datos, arrendadorId) {
    const invitacion = await this.repositorio.buscarInvitacionAceptada(datos.invitacionId, arrendadorId);
    if (!invitacion) throw new ErrorDominio('INVITACION_NO_ACEPTADA', 'No existe una invitación aceptada y propia.');
    if (invitacion.destinatarioId === arrendadorId) {
      throw new ErrorDominio('CONTRATO_CONSIGO_MISMO', 'Un usuario no puede crear un contrato consigo mismo.');
    }
    const periodos = await this.repositorio.listarPeriodosOcupados(invitacion.unidadId);
    const contrato = ContratoArrendamiento.crear({
      unidadId: invitacion.unidadId,
      arrendadorId,
      inquilinoId: invitacion.destinatarioId,
      inicio: datos.inicio,
      fin: datos.fin,
      canonMensual: dinero(datos.canonMensual),
      montoGarantia: dinero(datos.montoGarantia),
      diaVencimiento: datos.diaVencimiento,
      versionTerminos: datos.versionTerminos,
      invitacionAceptada: true
    }, periodos);
    return this.repositorio.crearReservando(contrato, invitacion.id);
  }

  async aceptarCondiciones(id, inquilinoId) {
    const datos = await this.repositorio.buscarContratoInquilino(id, inquilinoId);
    if (!datos) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    const contrato = mapearContrato(datos);
    contrato.aceptarCondiciones(inquilinoId, this.reloj());
    return this.repositorio.cambiarEstado(contrato, 'PENDIENTE_ACEPTACION');
  }

  async registrarGarantia(id, inquilinoId, datos) {
    const contrato = await this.repositorio.buscarContratoInquilino(id, inquilinoId);
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    if (contrato.estado !== 'PENDIENTE_GARANTIA') throw new ErrorDominio('TRANSICION_CONTRATO_INVALIDA', 'El contrato no admite garantía todavía.');
    const garantia = new GarantiaArrendamiento({ contratoId: id, importeRecibido: dinero(datos.importe), medio: datos.medio, referencia: datos.referencia });
    return this.repositorio.registrarGarantia(garantia, inquilinoId);
  }

  async confirmarGarantia(id, arrendadorId) {
    const datos = await this.repositorio.buscarContratoArrendador(id, arrendadorId);
    if (!datos?.garantia) throw new ErrorDominio('GARANTIA_NO_ENCONTRADA', 'No se registró la garantía.');
    const garantia = new GarantiaArrendamiento({
      ...datos.garantia,
      importeRecibido: dinero(datos.garantia.importeRecibido)
    });
    garantia.confirmar(dinero(datos.montoGarantia), this.reloj());
    return this.repositorio.confirmarGarantia(id, arrendadorId, garantia.confirmadoEn);
  }

  async activar(id, arrendadorId) {
    const datos = await this.repositorio.buscarContratoArrendador(id, arrendadorId);
    if (!datos) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    const contrato = mapearContrato(datos);
    const ocupados = await this.repositorio.listarPeriodosOcupados(contrato.unidadId, contrato.id);
    contrato.activar({ garantiaConfirmada: Boolean(datos.garantia?.confirmadoEn), periodosOcupados: ocupados });
    return this.repositorio.activarContrato(contrato);
  }

  async finalizar(id, arrendadorId) {
    const datos = await this.repositorio.buscarContratoArrendador(id, arrendadorId);
    if (!datos) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    const contrato = mapearContrato(datos);
    contrato.finalizar({ entregaConfirmada: datos.ocupacion?.estado === 'ENTREGADA' });
    return this.repositorio.finalizarConEntrega(id, arrendadorId);
  }
}
