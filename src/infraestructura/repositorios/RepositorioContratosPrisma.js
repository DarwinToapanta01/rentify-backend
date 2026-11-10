import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { PeriodoArrendamiento } from '../../dominio/objetos-valor/PeriodoArrendamiento.js';
import { RepositorioContratos } from '../../aplicacion/puertos/RepositorioContratos.js';

const fechaISO = (fecha) => new Date(fecha).toISOString().slice(0, 10);
const decimal = (dinero) => (dinero.centavos / 100).toFixed(2);
const incluirContrato = { garantia: { include: { liquidacion: true } }, unidad: { include: { propiedad: true } } };

export class RepositorioContratosPrisma extends RepositorioContratos {
  constructor(prisma) {
    super();
    this.db = prisma;
  }

  buscarInvitacionAceptada(id, arrendadorId) {
    return this.db.invitacion.findFirst({ where: { id, arrendadorId, estado: 'ACEPTADA', destinatarioId: { not: null }, contratoId: null } });
  }

  async listarPeriodosOcupados(unidadId, excluirContratoId) {
    const filas = await this.db.contrato.findMany({
      where: { unidadId, id: excluirContratoId ? { not: excluirContratoId } : undefined, estado: { in: ['PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO'] } },
      select: { inicio: true, fin: true }
    });
    return filas.map((fila) => new PeriodoArrendamiento(fechaISO(fila.inicio), fechaISO(fila.fin)));
  }

  async crearReservando(contrato, invitacionId) {
    for (let intento = 0; intento < 3; intento += 1) {
      try {
        return await this.db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${contrato.unidadId}))::text AS bloqueo`;
          const invitacion = await tx.invitacion.findFirst({
            where: { id: invitacionId, arrendadorId: contrato.arrendadorId, destinatarioId: contrato.inquilinoId, unidadId: contrato.unidadId, estado: 'ACEPTADA', contratoId: null }
          });
          if (!invitacion) throw new ErrorDominio('INVITACION_NO_ACEPTADA', 'La invitación ya no está disponible.');
          if (invitacion.destinatarioId === invitacion.arrendadorId) {
            throw new ErrorDominio('CONTRATO_CONSIGO_MISMO', 'Un usuario no puede crear un contrato consigo mismo.');
          }
          const solapado = await tx.contrato.findFirst({
            where: {
              unidadId: contrato.unidadId,
              estado: { in: ['PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO'] },
              inicio: { lt: new Date(`${contrato.fin}T00:00:00.000Z`) },
              fin: { gt: new Date(`${contrato.inicio}T00:00:00.000Z`) }
            }
          });
          if (solapado) throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'Existe un contrato superpuesto.');
          const creado = await tx.contrato.create({
            data: {
              unidadId: contrato.unidadId,
              arrendadorId: contrato.arrendadorId,
              inquilinoId: contrato.inquilinoId,
              inicio: new Date(`${contrato.inicio}T00:00:00.000Z`),
              fin: new Date(`${contrato.fin}T00:00:00.000Z`),
              canonMensual: decimal(contrato.canonMensual),
              montoGarantia: decimal(contrato.montoGarantia),
              diaVencimiento: contrato.diaVencimiento,
              estado: contrato.estado,
              versionTerminos: contrato.versionTerminos
            },
            include: incluirContrato
          });
          await tx.invitacion.update({ where: { id: invitacionId }, data: { contratoId: creado.id } });
          return creado;
        }, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (error instanceof ErrorDominio) throw error;
        if (error?.code === 'P2034' && intento < 2) continue;
        if (error?.code === 'P2002' || error?.message?.includes('Contrato_unidad_periodo_no_solapado')) {
          throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'Existe un contrato superpuesto.');
        }
        throw error;
      }
    }
    throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'No fue posible reservar el período.');
  }

  buscarContrato(id) { return this.db.contrato.findUnique({ where: { id }, include: incluirContrato }); }
  buscarContratoArrendador(id, arrendadorId) { return this.db.contrato.findFirst({ where: { id, arrendadorId }, include: incluirContrato }); }
  buscarContratoInquilino(id, inquilinoId) { return this.db.contrato.findFirst({ where: { id, inquilinoId }, include: incluirContrato }); }
  buscarContratoParticipante(id, usuarioId) {
    return this.db.contrato.findFirst({ where: { id, OR: [{ arrendadorId: usuarioId }, { inquilinoId: usuarioId }] }, include: incluirContrato });
  }

  async cambiarEstado(contrato, estadoEsperado) {
    const resultado = await this.db.contrato.updateMany({
      where: { id: contrato.id, estado: estadoEsperado },
      data: { estado: contrato.estado, aceptadoEn: contrato.aceptadoEn }
    });
    if (!resultado.count) throw new ErrorDominio('TRANSICION_CONTRATO_INVALIDA', 'El contrato cambió de estado.');
    return this.buscarContrato(contrato.id);
  }

  async registrarGarantia(garantia, inquilinoId) {
    try {
      return await this.db.$transaction(async (tx) => {
        const contrato = await tx.contrato.findFirst({ where: { id: garantia.contratoId, inquilinoId, estado: 'PENDIENTE_GARANTIA' }, select: { id: true } });
        if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
        return tx.garantia.create({
          data: { contratoId: garantia.contratoId, importeRecibido: decimal(garantia.importeRecibido), medio: garantia.medio, referencia: garantia.referencia }
        });
      });
    } catch (error) {
      if (error?.code === 'P2002') throw new ErrorDominio('GARANTIA_YA_REGISTRADA', 'El contrato ya tiene una garantía.');
      throw error;
    }
  }

  async confirmarGarantia(contratoId, arrendadorId, confirmadoEn) {
    const resultado = await this.db.garantia.updateMany({
      where: { contratoId, confirmadoEn: null, contrato: { arrendadorId, estado: 'PENDIENTE_GARANTIA' } },
      data: { confirmadoEn }
    });
    if (!resultado.count) throw new ErrorDominio('GARANTIA_NO_CONFIRMABLE', 'La garantía no puede confirmarse.');
    return this.db.garantia.findUnique({ where: { contratoId } });
  }

  async activarContrato(contrato) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${contrato.unidadId}))::text AS bloqueo`;
      const actual = await tx.contrato.findFirst({ where: { id: contrato.id, arrendadorId: contrato.arrendadorId, estado: 'PENDIENTE_GARANTIA', garantia: { confirmadoEn: { not: null } } } });
      if (!actual) throw new ErrorDominio('GARANTIA_NO_CONFIRMADA', 'El contrato no está listo para activarse.');
      return tx.contrato.update({ where: { id: contrato.id }, data: { estado: 'ACTIVO' }, include: incluirContrato });
    }, { isolationLevel: 'Serializable' });
  }

  listarCuotas(contratoId) {
    return this.db.cuota.findMany({ where: { contratoId }, include: { pagos: { orderBy: { presentadoEn: 'asc' } } }, orderBy: { periodo: 'asc' } });
  }

  async crearCuota(cuota, arrendadorId) {
    try {
      const contrato = await this.db.contrato.findFirst({ where: { id: cuota.contratoId, arrendadorId, estado: 'ACTIVO' }, select: { id: true } });
      if (!contrato) throw new ErrorDominio('CONTRATO_NO_ACTIVO', 'Contrato no disponible.');
      return await this.db.cuota.create({
        data: { id: cuota.id, contratoId: cuota.contratoId, periodo: cuota.periodo, venceEn: cuota.venceEn, canonBase: decimal(cuota.canonBase), descuento: decimal(cuota.descuento) }
      });
    } catch (error) {
      if (error?.code === 'P2002') throw new ErrorDominio('CUOTA_DUPLICADA', 'La cuota del período ya existe.');
      throw error;
    }
  }

  buscarCuotaInquilino(id, inquilinoId) {
    return this.db.cuota.findFirst({ where: { id, contrato: { inquilinoId } }, include: { pagos: true, contrato: true } });
  }

  buscarCuotaArrendador(id, arrendadorId) {
    return this.db.cuota.findFirst({ where: { id, contrato: { arrendadorId } }, include: { pagos: true, contrato: true } });
  }

  buscarCuotaParticipante(id, usuarioId) {
    return this.db.cuota.findFirst({
      where: { id, contrato: { OR: [{ arrendadorId: usuarioId }, { inquilinoId: usuarioId }] } },
      include: { pagos: true, contrato: true }
    });
  }

  async registrarPago(cuota, pago) {
    return this.db.$transaction(async (tx) => {
      const pendiente = await tx.pago.findFirst({ where: { cuotaId: cuota.id, estado: 'PENDIENTE_APROBACION' } });
      if (pendiente) throw new ErrorDominio('PAGO_PENDIENTE_EXISTENTE', 'Ya existe un pago pendiente de revisión.');
      const actualizada = await tx.cuota.updateMany({ where: { id: cuota.id, estado: { in: ['PENDIENTE', 'VENCIDA'] } }, data: { estado: 'EN_REVISION' } });
      if (!actualizada.count) throw new ErrorDominio('CUOTA_NO_PAGABLE', 'La cuota no admite pagos.');
      return tx.pago.create({
        data: { cuotaId: pago.cuotaId, inquilinoId: pago.inquilinoId, importe: decimal(pago.importe), medio: pago.medio, referencia: pago.referencia, fechaDeclarada: pago.presentadoEn, presentadoEn: pago.presentadoEn }
      });
    });
  }

  buscarPagoArrendador(id, arrendadorId) {
    return this.db.pago.findFirst({ where: { id, cuota: { contrato: { arrendadorId } } }, include: { cuota: true } });
  }

  async aprobarPago(pago, cuota) {
    return this.db.$transaction(async (tx) => {
      const revisado = await tx.pago.updateMany({ where: { id: pago.id, estado: 'PENDIENTE_APROBACION' }, data: { estado: 'APROBADO', revisadoEn: pago.revisadoEn } });
      if (!revisado.count) throw new ErrorDominio('PAGO_YA_REVISADO', 'El pago ya fue revisado.');
      await tx.cuota.update({ where: { id: cuota.id }, data: { estado: 'PAGADA', pagadaEn: cuota.pagadaEn, moraConfirmada: decimal(cuota.moraConfirmada) } });
      return tx.pago.findUnique({ where: { id: pago.id }, include: { cuota: true } });
    });
  }

  async rechazarPago(pago, cuota) {
    return this.db.$transaction(async (tx) => {
      const revisado = await tx.pago.updateMany({ where: { id: pago.id, estado: 'PENDIENTE_APROBACION' }, data: { estado: 'RECHAZADO', revisadoEn: pago.revisadoEn, observacion: pago.observacion } });
      if (!revisado.count) throw new ErrorDominio('PAGO_YA_REVISADO', 'El pago ya fue revisado.');
      await tx.cuota.update({ where: { id: cuota.id }, data: { estado: 'PENDIENTE' } });
      return tx.pago.findUnique({ where: { id: pago.id }, include: { cuota: true } });
    });
  }

  async actualizarCanonCuota(cuota, arrendadorId) {
    const resultado = await this.db.cuota.updateMany({ where: { id: cuota.id, estado: { not: 'PAGADA' }, contrato: { arrendadorId } }, data: { canonBase: decimal(cuota.canonBase) } });
    if (!resultado.count) throw new ErrorDominio('CUOTA_PAGADA_INMUTABLE', 'Una cuota pagada no puede modificarse.');
    return this.buscarCuotaArrendador(cuota.id, arrendadorId);
  }

  async crearCargo(datos, arrendadorId) {
    const contrato = await this.db.contrato.findFirst({ where: { id: datos.contratoId, arrendadorId, garantia: { liquidacion: null } }, select: { id: true } });
    if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
    return this.db.cargoMantenimiento.create({ data: { contratoId: datos.contratoId, descripcion: datos.descripcion, importe: decimal(datos.importe) } });
  }

  async aprobarCargo(id, arrendadorId, ahora) {
    return this.db.$transaction(async (tx) => {
      const cargo = await tx.cargoMantenimiento.findFirst({
        where: { id, estado: 'PENDIENTE', contrato: { arrendadorId, garantia: { liquidacion: null } } },
        select: { contratoId: true }
      });
      if (!cargo) throw new ErrorDominio('CARGO_NO_ENCONTRADO', 'Cargo no encontrado o ya revisado.');
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'liquidacion:' + cargo.contratoId}))::text AS bloqueo`;
      const resultado = await tx.cargoMantenimiento.updateMany({
        where: { id, estado: 'PENDIENTE', contrato: { arrendadorId, garantia: { liquidacion: null } } },
        data: { estado: 'APROBADO', aprobadoEn: ahora }
      });
      if (!resultado.count) throw new ErrorDominio('CARGO_NO_ENCONTRADO', 'Cargo no encontrado o ya revisado.');
      return tx.cargoMantenimiento.findUnique({ where: { id } });
    });
  }

  async liquidarGarantiaAtomica({ contratoId, arrendadorId, ahora, calcular }) {
    for (let intento = 0; intento < 3; intento += 1) {
      try {
        return await this.db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'liquidacion:' + contratoId}))::text AS bloqueo`;
          const contrato = await tx.contrato.findFirst({
            where: { id: contratoId, arrendadorId },
            include: { garantia: { include: { liquidacion: true } } }
          });
          if (!contrato) throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.');
          if (contrato.estado !== 'FINALIZADO') throw new ErrorDominio('CONTRATO_NO_FINALIZADO', 'Debe finalizar el contrato antes de liquidar.');
          if (!contrato.garantia?.confirmadoEn) throw new ErrorDominio('GARANTIA_NO_CONFIRMADA', 'La garantía no está confirmada.');
          if (contrato.garantia.liquidacion) return contrato.garantia.liquidacion;

          const cargos = await tx.cargoMantenimiento.findMany({
            where: { contratoId, estado: 'APROBADO', liquidadoEn: null },
            orderBy: { creadoEn: 'asc' }
          });
          const resultado = calcular({
            garantiaRecibida: String(contrato.garantia.importeRecibido),
            cargos: cargos.map((cargo) => ({ id: cargo.id, importe: String(cargo.importe), estado: cargo.estado }))
          });
          const liquidacion = await tx.liquidacionGarantia.create({
            data: {
              garantiaId: contrato.garantia.id,
              montoCargos: decimal(resultado.totalCargos),
              montoDevolucion: decimal(resultado.devolucion),
              saldoPendiente: decimal(resultado.saldoPendiente),
              calculadoEn: ahora
            }
          });
          if (cargos.length) {
            await tx.cargoMantenimiento.updateMany({
              where: { id: { in: cargos.map((cargo) => cargo.id) }, estado: 'APROBADO', liquidadoEn: null },
              data: { liquidadoEn: ahora }
            });
          }
          return liquidacion;
        }, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (error?.code === 'P2034' && intento < 2) continue;
        if (error?.code !== 'P2002' && error?.code !== 'P2034') throw error;
        const garantia = await this.db.garantia.findFirst({
          where: { contratoId, contrato: { arrendadorId } },
          include: { liquidacion: true }
        });
        if (garantia?.liquidacion) return garantia.liquidacion;
        throw error;
      }
    }
    throw new ErrorDominio('LIQUIDACION_NO_DISPONIBLE', 'No fue posible liquidar la garantía.');
  }
}
