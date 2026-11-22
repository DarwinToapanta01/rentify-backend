import { RenovacionContrato } from '../../dominio/entidades/RenovacionContrato.js';
import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { Dinero } from '../../dominio/objetos-valor/Dinero.js';
import { ClasificadorSituacionContrato } from '../../dominio/servicios/ClasificadorSituacionContrato.js';

const fechaISO = (valor) => new Date(valor).toISOString().slice(0, 10);
const dinero = (valor) => Dinero.desdeDolares(String(valor));

function mapearRenovacion(datos) {
  return new RenovacionContrato({
    ...datos,
    inicioAnterior: fechaISO(datos.inicioAnterior),
    finAnterior: fechaISO(datos.finAnterior),
    inicioPropuesto: fechaISO(datos.inicioPropuesto),
    finPropuesto: fechaISO(datos.finPropuesto),
    canonAnterior: dinero(datos.canonAnterior),
    canonPropuesto: dinero(datos.canonPropuesto)
  });
}

export class GestionarCicloContrato {
  constructor({ repositorio, reloj = () => new Date() }) {
    this.repositorio = repositorio;
    this.reloj = reloj;
  }

  async proponerRenovacion(contratoId, arrendadorId, datos) {
    const contrato = await this.repositorio.buscarContratoArrendador(contratoId, arrendadorId);
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    if (contrato.estado !== 'ACTIVO') throw new ErrorDominio('CONTRATO_NO_RENOVABLE', 'Solo puede renovarse un contrato activo.');
    if (!contrato.inquilinoId) throw new ErrorDominio('CONTRATO_NO_RENOVABLE', 'El contrato no tiene arrendatario.');
    if (contrato.ocupacion?.estado === 'ENTREGADA') throw new ErrorDominio('CONTRATO_NO_RENOVABLE', 'La unidad ya fue entregada.');
    const renovacion = new RenovacionContrato({
      contratoId,
      arrendadorId,
      inquilinoId: contrato.inquilinoId,
      inicioAnterior: fechaISO(contrato.inicio),
      finAnterior: fechaISO(contrato.fin),
      inicioPropuesto: datos.inicio,
      finPropuesto: datos.fin,
      canonAnterior: dinero(contrato.canonMensual),
      canonPropuesto: dinero(datos.canonMensual),
      versionTerminos: datos.versionTerminos,
      propuestaEn: this.reloj()
    });
    return this.repositorio.proponerRenovacionAtomica(renovacion);
  }

  async aceptarRenovacion(renovacionId, inquilinoId) {
    const datos = await this.repositorio.buscarRenovacionInquilino(renovacionId, inquilinoId);
    if (!datos) throw new ErrorDominio('RENOVACION_NO_ENCONTRADA', 'Renovación no encontrada.');
    if (datos.estado === 'ACEPTADA') return datos;
    const renovacion = mapearRenovacion(datos);
    renovacion.aceptar(inquilinoId, this.reloj());
    return this.repositorio.aceptarRenovacionAtomica(renovacion);
  }

  async rechazarRenovacion(renovacionId, inquilinoId) {
    const datos = await this.repositorio.buscarRenovacionInquilino(renovacionId, inquilinoId);
    if (!datos) throw new ErrorDominio('RENOVACION_NO_ENCONTRADA', 'Renovación no encontrada.');
    if (datos.estado === 'RECHAZADA') return datos;
    const renovacion = mapearRenovacion(datos);
    renovacion.rechazar(inquilinoId, this.reloj());
    return this.repositorio.rechazarRenovacion(renovacion);
  }

  async listarRenovaciones(contratoId, usuarioId) {
    const contrato = await this.repositorio.buscarContratoParticipante(contratoId, usuarioId);
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    return this.repositorio.listarRenovaciones(contratoId, usuarioId);
  }

  async solicitarEntrega(contratoId, inquilinoId) {
    const contrato = await this.repositorio.buscarContratoInquilino(contratoId, inquilinoId);
    if (!contrato || !['ACTIVO', 'FINALIZADO'].includes(contrato.estado)) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no disponible para entrega.');
    return this.repositorio.solicitarEntregaAtomica(contratoId, inquilinoId, this.reloj());
  }

  async confirmarEntrega(contratoId, arrendadorId) {
    const contrato = await this.repositorio.buscarContratoArrendador(contratoId, arrendadorId);
    if (!contrato || !['ACTIVO', 'FINALIZADO'].includes(contrato.estado)) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no disponible para entrega.');
    return this.repositorio.confirmarEntregaAtomica(contratoId, arrendadorId, this.reloj());
  }

  async consultarOcupacion(contratoId, usuarioId) {
    const ocupacion = await this.repositorio.buscarOcupacionParticipante(contratoId, usuarioId);
    if (!ocupacion) throw new ErrorDominio('OCUPACION_NO_ENCONTRADA', 'Ocupación no encontrada.');
    return ocupacion;
  }

  async consultarSituaciones(usuario, { relacion, situacion, dias }) {
    const capacidades = usuario.capacidades ?? [usuario.rol];
    if (relacion !== 'TODOS' && !capacidades.includes(relacion)) throw new ErrorDominio('ACCESO_DENEGADO', 'No tiene la capacidad requerida.');
    let relacionEfectiva = relacion;
    if (relacion === 'TODOS' && capacidades.length === 1) relacionEfectiva = capacidades[0];
    const contratos = await this.repositorio.listarContratosCiclo(usuario.id, relacionEfectiva);
    return contratos.map((contrato) => ({
      ...contrato,
      situaciones: ClasificadorSituacionContrato.clasificar(contrato, this.reloj(), dias)
    })).filter((contrato) => !situacion || contrato.situaciones.includes(situacion));
  }
}
