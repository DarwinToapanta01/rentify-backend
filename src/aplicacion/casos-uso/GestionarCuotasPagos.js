import { randomUUID } from 'node:crypto';
import { Cuota } from '../../dominio/entidades/Cuota.js';
import { PagoArrendamiento } from '../../dominio/entidades/PagoArrendamiento.js';
import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { Dinero } from '../../dominio/objetos-valor/Dinero.js';
import { CalculadorDescuentoPuntualidad } from '../../dominio/servicios/CalculadorDescuentoPuntualidad.js';
import { CalculadorMora } from '../../dominio/servicios/CalculadorMora.js';

const dinero = (valor) => Dinero.desdeDolares(String(valor));
const unDia = 24 * 60 * 60 * 1000;
const soloFecha = (valor) => new Date(`${new Date(valor).toISOString().slice(0, 10)}T00:00:00.000Z`);
const diasEntre = (desde, hasta) => Math.max(0, Math.floor((soloFecha(hasta) - soloFecha(desde)) / unDia));
const siguientePeriodo = (periodo) => {
  const [ano, mes] = periodo.split('-').map(Number);
  const fecha = new Date(Date.UTC(ano, mes, 1));
  return fecha.toISOString().slice(0, 7);
};

function mapearCuota(datos) {
  return new Cuota({
    ...datos,
    canonBase: dinero(datos.canonBase),
    descuento: dinero(datos.descuento),
    moraConfirmada: dinero(datos.moraConfirmada)
  });
}

function pagoDominio(datos) {
  return new PagoArrendamiento({ ...datos, importe: dinero(datos.importe) });
}

export class GestionarCuotasPagos {
  constructor({ repositorio, reloj = () => new Date(), porcentajeMoraDiaria = 1 }) {
    this.repositorio = repositorio;
    this.reloj = reloj;
    this.porcentajeMoraDiaria = porcentajeMoraDiaria;
  }

  async listar(contratoId, usuario) {
    const contrato = await this.repositorio.buscarContratoParticipante(contratoId, usuario.id);
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    return this.repositorio.listarCuotas(contratoId);
  }

  async generarSiguiente(contratoId, arrendadorId) {
    const contrato = await this.repositorio.buscarContratoArrendador(contratoId, arrendadorId);
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    if (contrato.estado !== 'ACTIVO') throw new ErrorDominio('CONTRATO_NO_ACTIVO', 'Solo se generan cuotas para contratos activos.');
    const cuotas = await this.repositorio.listarCuotas(contratoId);
    const periodo = cuotas.length ? siguientePeriodo(cuotas.at(-1).periodo) : new Date(contrato.inicio).toISOString().slice(0, 7);
    if (`${periodo}-01` >= new Date(contrato.fin).toISOString().slice(0, 10)) throw new ErrorDominio('CONTRATO_SIN_PERIODOS', 'No quedan períodos por generar.');

    const historial = cuotas.map((cuota) => {
      const aprobado = cuota.pagos?.find((pago) => pago.estado === 'APROBADO');
      const diasAnticipacion = aprobado ? diasEntre(aprobado.presentadoEn, cuota.venceEn) : 0;
      return {
        pagoAprobado: Boolean(aprobado),
        diasAnticipacion,
        beneficiado: dinero(String(cuota.descuento)).centavos > 0
      };
    });
    const habilitado = CalculadorDescuentoPuntualidad.evaluarHistorial(historial);
    const calculo = CalculadorDescuentoPuntualidad.calcularCuota({ canon: dinero(contrato.canonMensual), descuentoHabilitado: habilitado });
    const venceEn = new Date(`${periodo}-${String(contrato.diaVencimiento).padStart(2, '0')}T00:00:00.000Z`);
    const cuota = new Cuota({ id: randomUUID(), contratoId, periodo, venceEn, canonBase: dinero(contrato.canonMensual), descuento: calculo.descuento });
    return this.repositorio.crearCuota(cuota, arrendadorId);
  }

  async registrarPago(cuotaId, inquilinoId, datos) {
    const fila = await this.repositorio.buscarCuotaInquilino(cuotaId, inquilinoId);
    if (!fila) throw new ErrorDominio('CUOTA_NO_ENCONTRADA', 'Cuota no encontrada.');
    const cuota = mapearCuota(fila);
    cuota.registrarPagoPendiente();
    const ahora = this.reloj();
    const pago = new PagoArrendamiento({ cuotaId, inquilinoId, importe: dinero(datos.importe), medio: datos.medio, referencia: datos.referencia, presentadoEn: ahora });
    return this.repositorio.registrarPago(cuota, pago);
  }

  async aprobarPago(pagoId, arrendadorId) {
    const fila = await this.repositorio.buscarPagoArrendador(pagoId, arrendadorId);
    if (!fila) throw new ErrorDominio('PAGO_NO_ENCONTRADO', 'Pago no encontrado.');
    if (fila.inquilinoId === arrendadorId) throw new ErrorDominio('ACCESO_DENEGADO', 'Un usuario no puede aprobar su propio pago.');
    const cuota = mapearCuota(fila.cuota);
    const pago = pagoDominio(fila);
    const diasAtraso = diasEntre(cuota.venceEn, pago.presentadoEn);
    const mora = CalculadorMora.calcular(cuota.canonBase, diasAtraso, this.porcentajeMoraDiaria);
    const total = cuota.totalSinMora().sumar(mora);
    pago.aprobar(total, this.reloj());
    cuota.aprobarPago({ pagadaEn: pago.presentadoEn, mora });
    return this.repositorio.aprobarPago(pago, cuota);
  }

  async rechazarPago(pagoId, arrendadorId, observacion) {
    const fila = await this.repositorio.buscarPagoArrendador(pagoId, arrendadorId);
    if (!fila) throw new ErrorDominio('PAGO_NO_ENCONTRADO', 'Pago no encontrado.');
    if (fila.inquilinoId === arrendadorId) throw new ErrorDominio('ACCESO_DENEGADO', 'Un usuario no puede revisar su propio pago.');
    const cuota = mapearCuota(fila.cuota);
    const pago = pagoDominio(fila);
    pago.rechazar(observacion, this.reloj());
    cuota.rechazarPago();
    return this.repositorio.rechazarPago(pago, cuota);
  }

  async consultarMora(cuotaId, usuario) {
    const fila = await this.repositorio.buscarCuotaParticipante(cuotaId, usuario.id);
    if (!fila) throw new ErrorDominio('CUOTA_NO_ENCONTRADA', 'Cuota no encontrada.');
    const cuota = mapearCuota(fila);
    const corte = cuota.pagadaEn ?? this.reloj();
    const diasAtraso = diasEntre(cuota.venceEn, corte);
    const mora = cuota.estado === 'PAGADA' ? cuota.moraConfirmada : CalculadorMora.calcular(cuota.canonBase, diasAtraso, this.porcentajeMoraDiaria);
    return { cuotaId, diasAtraso, porcentajeDiario: this.porcentajeMoraDiaria, mora: mora.aJSON() };
  }

  async modificarCanon(cuotaId, arrendadorId, canonBase) {
    const fila = await this.repositorio.buscarCuotaArrendador(cuotaId, arrendadorId);
    if (!fila) throw new ErrorDominio('CUOTA_NO_ENCONTRADA', 'Cuota no encontrada.');
    const cuota = mapearCuota(fila);
    cuota.cambiarCanon(dinero(canonBase));
    return this.repositorio.actualizarCanonCuota(cuota, arrendadorId);
  }
}
