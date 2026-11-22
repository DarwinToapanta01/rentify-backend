import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { PeriodoArrendamiento } from '../../dominio/objetos-valor/PeriodoArrendamiento.js';
import { RepositorioContratos } from '../../aplicacion/puertos/RepositorioContratos.js';

const fechaISO = (fecha) => new Date(fecha).toISOString().slice(0, 10);
const decimal = (dinero) => (dinero.centavos / 100).toFixed(2);
const incluirContrato = { garantia: { include: { liquidacion: true } }, ocupacion: true, unidad: { include: { propiedad: true } } };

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
          const ocupacionNoResuelta = await tx.ocupacionContrato.findFirst({
            where: { unidadId: contrato.unidadId, estado: { not: 'ENTREGADA' } }, select: { id: true }
          });
          if (ocupacionNoResuelta) throw new ErrorDominio('UNIDAD_OCUPADA', 'La unidad conserva una ocupación sin entrega confirmada.');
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
    const ocupadaEn = new Date();
    for (let intento = 0; intento < 3; intento += 1) {
      try {
        return await this.db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${contrato.unidadId}))::text AS bloqueo`;
          const actual = await tx.contrato.findFirst({ where: { id: contrato.id, arrendadorId: contrato.arrendadorId, estado: 'PENDIENTE_GARANTIA', garantia: { confirmadoEn: { not: null } } } });
          if (!actual) throw new ErrorDominio('GARANTIA_NO_CONFIRMADA', 'El contrato no está listo para activarse.');
          const otraOcupacion = await tx.ocupacionContrato.findFirst({ where: { unidadId: contrato.unidadId, contratoId: { not: contrato.id }, estado: { not: 'ENTREGADA' } } });
          if (otraOcupacion) throw new ErrorDominio('UNIDAD_OCUPADA', 'La unidad conserva una ocupación sin entrega confirmada.');
          await tx.ocupacionContrato.create({ data: { contratoId: contrato.id, unidadId: contrato.unidadId, estado: 'OCUPADA', ocupadaEn } });
          return tx.contrato.update({ where: { id: contrato.id }, data: { estado: 'ACTIVO' }, include: incluirContrato });
        }, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (error instanceof ErrorDominio) throw error;
        if (error?.code === 'P2034') {
          if (intento < 2) continue;
          throw new ErrorDominio('ACTIVACION_NO_DISPONIBLE', 'No fue posible activar el contrato por concurrencia.');
        }
        throw error;
      }
    }
    throw new ErrorDominio('ACTIVACION_NO_DISPONIBLE', 'No fue posible activar el contrato.');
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

  async proponerRenovacionAtomica(renovacion) {
    for (let intento = 0; intento < 3; intento += 1) {
      try {
        return await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${renovacion.contratoId}))::text AS bloqueo`;
        const contrato = await tx.contrato.findFirst({
          where: { id: renovacion.contratoId, arrendadorId: renovacion.arrendadorId, estado: 'ACTIVO' },
          include: { ocupacion: true }
        });
        if (!contrato || contrato.inquilinoId !== renovacion.inquilinoId) throw new ErrorDominio('CONTRATO_NO_RENOVABLE', 'El contrato no puede renovarse.');
        if (contrato.ocupacion?.estado === 'ENTREGADA') throw new ErrorDominio('CONTRATO_NO_RENOVABLE', 'La unidad ya fue entregada.');
        if (fechaISO(contrato.fin) !== renovacion.inicioPropuesto) throw new ErrorDominio('RENOVACION_DESACTUALIZADA', 'El período contractual cambió.');
        const otraOcupacion = await tx.ocupacionContrato.findFirst({ where: { unidadId: contrato.unidadId, contratoId: { not: contrato.id }, estado: { not: 'ENTREGADA' } } });
        if (otraOcupacion) throw new ErrorDominio('UNIDAD_OCUPADA', 'Existe otra ocupación sin resolver en la unidad.');
        const solapado = await tx.contrato.findFirst({
          where: {
            unidadId: contrato.unidadId, id: { not: contrato.id }, estado: { in: ['PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO'] },
            inicio: { lt: new Date(`${renovacion.finPropuesto}T00:00:00.000Z`) },
            fin: { gt: new Date(`${renovacion.inicioPropuesto}T00:00:00.000Z`) }
          }
        });
        if (solapado) throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'La renovación se superpone con otra reserva.');
        return tx.renovacionContrato.create({ data: {
          contratoId: renovacion.contratoId, arrendadorId: renovacion.arrendadorId, inquilinoId: renovacion.inquilinoId,
          inicioAnterior: new Date(`${renovacion.inicioAnterior}T00:00:00.000Z`), finAnterior: new Date(`${renovacion.finAnterior}T00:00:00.000Z`),
          inicioPropuesto: new Date(`${renovacion.inicioPropuesto}T00:00:00.000Z`), finPropuesto: new Date(`${renovacion.finPropuesto}T00:00:00.000Z`),
          canonAnterior: decimal(renovacion.canonAnterior), canonPropuesto: decimal(renovacion.canonPropuesto), versionTerminos: renovacion.versionTerminos,
          propuestaEn: renovacion.propuestaEn
        } });
        }, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (error instanceof ErrorDominio) throw error;
        if (error?.code === 'P2034' && intento < 2) continue;
        if (error?.code === 'P2002') throw new ErrorDominio('RENOVACION_PENDIENTE', 'El contrato ya tiene una renovación pendiente.');
        throw error;
      }
    }
    throw new ErrorDominio('RENOVACION_NO_DISPONIBLE', 'No fue posible registrar la renovación.');
  }

  buscarRenovacionInquilino(id, inquilinoId) {
    return this.db.renovacionContrato.findFirst({ where: { id, inquilinoId }, include: { contrato: { include: { ocupacion: true } } } });
  }

  async aceptarRenovacionAtomica(renovacion) {
    for (let intento = 0; intento < 3; intento += 1) {
      try {
        return await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${renovacion.contratoId}))::text AS bloqueo`;
        const actual = await tx.renovacionContrato.findFirst({ where: { id: renovacion.id, inquilinoId: renovacion.inquilinoId }, include: { contrato: { include: { ocupacion: true } } } });
        if (!actual) throw new ErrorDominio('RENOVACION_NO_ENCONTRADA', 'Renovación no encontrada.');
        if (actual.estado === 'ACEPTADA') return actual;
        if (actual.estado !== 'PENDIENTE') throw new ErrorDominio('RENOVACION_NO_PENDIENTE', 'La renovación ya fue decidida.');
        const contrato = actual.contrato;
        if (contrato.estado !== 'ACTIVO' || contrato.ocupacion?.estado === 'ENTREGADA' || fechaISO(contrato.fin) !== fechaISO(actual.inicioPropuesto)) {
          throw new ErrorDominio('RENOVACION_DESACTUALIZADA', 'El contrato ya no admite esta renovación.');
        }
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${contrato.unidadId}))::text AS bloqueo_unidad`;
        const otraOcupacion = await tx.ocupacionContrato.findFirst({ where: { unidadId: contrato.unidadId, contratoId: { not: contrato.id }, estado: { not: 'ENTREGADA' } } });
        if (otraOcupacion) throw new ErrorDominio('UNIDAD_OCUPADA', 'Existe otra ocupación sin resolver en la unidad.');
        const solapado = await tx.contrato.findFirst({ where: {
          unidadId: contrato.unidadId, id: { not: contrato.id }, estado: { in: ['PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO'] },
          inicio: { lt: actual.finPropuesto }, fin: { gt: actual.inicioPropuesto }
        } });
        if (solapado) throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'La renovación se superpone con otra reserva.');
        await tx.contrato.update({ where: { id: contrato.id }, data: { fin: actual.finPropuesto, canonMensual: actual.canonPropuesto, versionTerminos: actual.versionTerminos ?? contrato.versionTerminos } });
        return tx.renovacionContrato.update({ where: { id: actual.id }, data: { estado: 'ACEPTADA', aceptadaEn: renovacion.aceptadaEn } });
        }, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (error instanceof ErrorDominio) throw error;
        if (error?.code === 'P2034' && intento < 2) continue;
        if (error?.message?.includes('Contrato_unidad_periodo_no_solapado')) throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'La renovación se superpone con otra reserva.');
        throw error;
      }
    }
    throw new ErrorDominio('RENOVACION_NO_DISPONIBLE', 'No fue posible aceptar la renovación.');
  }

  async rechazarRenovacion(renovacion) {
    const resultado = await this.db.renovacionContrato.updateMany({
      where: { id: renovacion.id, inquilinoId: renovacion.inquilinoId, estado: 'PENDIENTE' },
      data: { estado: 'RECHAZADA', rechazadaEn: renovacion.rechazadaEn }
    });
    if (!resultado.count) throw new ErrorDominio('RENOVACION_NO_PENDIENTE', 'La renovación ya fue decidida.');
    return this.db.renovacionContrato.findUnique({ where: { id: renovacion.id } });
  }

  listarRenovaciones(contratoId, usuarioId) {
    return this.db.renovacionContrato.findMany({
      where: { contratoId, contrato: { OR: [{ arrendadorId: usuarioId }, { inquilinoId: usuarioId }] } },
      orderBy: [{ propuestaEn: 'desc' }, { id: 'asc' }]
    });
  }

  buscarOcupacionParticipante(contratoId, usuarioId) {
    return this.db.ocupacionContrato.findFirst({
      where: { contratoId, contrato: { OR: [{ arrendadorId: usuarioId }, { inquilinoId: usuarioId }] } }
    });
  }

  async solicitarEntregaAtomica(contratoId, inquilinoId, ahora) {
    return this.db.$transaction(async (tx) => {
      const contrato = await tx.contrato.findFirst({ where: { id: contratoId, inquilinoId, estado: { in: ['ACTIVO', 'FINALIZADO'] } }, include: { ocupacion: true } });
      if (!contrato?.ocupacion) throw new ErrorDominio('OCUPACION_NO_ENCONTRADA', 'Ocupación no encontrada.');
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${contrato.unidadId}))::text AS bloqueo`;
      const ocupacion = await tx.ocupacionContrato.findUnique({ where: { contratoId } });
      if (ocupacion.estado === 'ENTREGA_PENDIENTE') return ocupacion;
      if (ocupacion.estado === 'ENTREGADA') throw new ErrorDominio('UNIDAD_YA_ENTREGADA', 'La unidad ya fue entregada.');
      return tx.ocupacionContrato.update({ where: { contratoId }, data: { estado: 'ENTREGA_PENDIENTE', solicitadaEn: ahora, solicitadaPorId: inquilinoId } });
    });
  }

  async confirmarEntregaAtomica(contratoId, arrendadorId, ahora) {
    return this.db.$transaction(async (tx) => {
      const contrato = await tx.contrato.findFirst({ where: { id: contratoId, arrendadorId, estado: { in: ['ACTIVO', 'FINALIZADO'] } }, include: { ocupacion: true } });
      if (!contrato?.ocupacion) throw new ErrorDominio('OCUPACION_NO_ENCONTRADA', 'Ocupación no encontrada.');
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${contrato.unidadId}))::text AS bloqueo`;
      const ocupacion = await tx.ocupacionContrato.findUnique({ where: { contratoId } });
      if (ocupacion.estado === 'ENTREGADA') return ocupacion;
      if (ocupacion.estado !== 'ENTREGA_PENDIENTE') throw new ErrorDominio('ENTREGA_NO_SOLICITADA', 'El arrendatario debe solicitar la entrega primero.');
      return tx.ocupacionContrato.update({ where: { contratoId }, data: { estado: 'ENTREGADA', entregadaEn: ahora, confirmadaPorId: arrendadorId } });
    });
  }

  async finalizarConEntrega(contratoId, arrendadorId) {
    return this.db.$transaction(async (tx) => {
      const resultado = await tx.contrato.updateMany({ where: { id: contratoId, arrendadorId, estado: 'ACTIVO', ocupacion: { estado: 'ENTREGADA' } }, data: { estado: 'FINALIZADO' } });
      if (!resultado.count) throw new ErrorDominio('ENTREGA_NO_CONFIRMADA', 'La unidad debe entregarse antes de finalizar el contrato.');
      return tx.contrato.findUnique({ where: { id: contratoId }, include: incluirContrato });
    });
  }

  listarContratosCiclo(usuarioId, relacion) {
    const where = relacion === 'ARRENDADOR' ? { arrendadorId: usuarioId } : relacion === 'ARRENDATARIO' ? { inquilinoId: usuarioId } : { OR: [{ arrendadorId: usuarioId }, { inquilinoId: usuarioId }] };
    return this.db.contrato.findMany({
      where,
      include: { ocupacion: true, renovaciones: { where: { estado: 'PENDIENTE' }, orderBy: { propuestaEn: 'desc' } } },
      orderBy: [{ fin: 'asc' }, { id: 'asc' }]
    });
  }
}
