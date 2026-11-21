import { RepositorioConsultasPaneles } from '../../aplicacion/puertos/RepositorioConsultasPaneles.js';

const participante = (usuarioId) => ({ OR: [{ arrendadorId: usuarioId }, { inquilinoId: usuarioId }] });
const paginacion = (pagina, limite, total) => ({
  pagina,
  limite,
  total,
  totalPaginas: total === 0 ? 0 : Math.ceil(total / limite)
});

const contratoLista = {
  id: true,
  arrendadorId: true,
  inquilinoId: true,
  estado: true,
  inicio: true,
  fin: true,
  canonMensual: true,
  montoGarantia: true,
  diaVencimiento: true,
  aceptadoEn: true,
  creadoEn: true,
  unidad: { select: { id: true, codigo: true, tipo: true, propiedad: { select: { id: true, nombre: true, direccion: true } } } },
  arrendador: { select: { id: true, nombre: true, apellido: true } },
  inquilino: { select: { id: true, nombre: true, apellido: true } },
  _count: { select: { cuotas: true, cargos: true } }
};

export class RepositorioConsultasPanelesPrisma extends RepositorioConsultasPaneles {
  constructor(prisma) {
    super();
    this.db = prisma;
  }

  async listarContratos({ usuarioId, relacion, estado, pagina, limite, ordenar, direccion }) {
    const relacionUsuario = relacion === 'ARRENDADOR'
      ? { arrendadorId: usuarioId }
      : relacion === 'ARRENDATARIO'
        ? { inquilinoId: usuarioId }
        : participante(usuarioId);
    const where = { ...relacionUsuario, ...(estado ? { estado } : {}) };
    const [total, items] = await this.db.$transaction([
      this.db.contrato.count({ where }),
      this.db.contrato.findMany({
        where,
        select: contratoLista,
        orderBy: [{ [ordenar]: direccion }, { id: 'asc' }],
        skip: (pagina - 1) * limite,
        take: limite
      })
    ]);
    return { items, paginacion: paginacion(pagina, limite, total) };
  }

  obtenerContratoParticipante(contratoId, usuarioId) {
    return this.db.contrato.findFirst({
      where: { id: contratoId, ...participante(usuarioId) },
      select: {
        ...contratoLista,
        versionTerminos: true,
        garantia: { include: { liquidacion: true } }
      }
    });
  }

  async listarCuotas({ contratoId, usuarioId, pagina, limite, estado, periodoDesde, periodoHasta }) {
    const where = {
      contratoId,
      contrato: participante(usuarioId),
      ...(estado ? { estado } : {}),
      ...(periodoDesde || periodoHasta ? { periodo: { ...(periodoDesde ? { gte: periodoDesde } : {}), ...(periodoHasta ? { lte: periodoHasta } : {}) } } : {})
    };
    const incluir = { pagos: { orderBy: [{ presentadoEn: 'desc' }, { id: 'asc' }] } };
    if (!pagina && !limite && !estado && !periodoDesde && !periodoHasta) {
      return this.db.cuota.findMany({ where, include: incluir, orderBy: [{ periodo: 'asc' }, { id: 'asc' }] });
    }
    const paginaFinal = pagina ?? 1;
    const limiteFinal = limite ?? 20;
    const [total, items] = await this.db.$transaction([
      this.db.cuota.count({ where }),
      this.db.cuota.findMany({
        where,
        include: incluir,
        orderBy: [{ periodo: 'desc' }, { id: 'asc' }],
        skip: (paginaFinal - 1) * limiteFinal,
        take: limiteFinal
      })
    ]);
    return { items, paginacion: paginacion(paginaFinal, limiteFinal, total) };
  }

  async listarPagos({ contratoId, usuarioId, pagina, limite, estado }) {
    const where = { cuota: { contratoId, contrato: participante(usuarioId) }, ...(estado ? { estado } : {}) };
    const [total, items] = await this.db.$transaction([
      this.db.pago.count({ where }),
      this.db.pago.findMany({
        where,
        include: { cuota: { select: { id: true, periodo: true, venceEn: true, estado: true } } },
        orderBy: [{ presentadoEn: 'desc' }, { id: 'asc' }],
        skip: (pagina - 1) * limite,
        take: limite
      })
    ]);
    return { items, paginacion: paginacion(pagina, limite, total) };
  }

  obtenerGarantia(contratoId, usuarioId) {
    return this.db.garantia.findFirst({
      where: { contratoId, contrato: participante(usuarioId) },
      include: { liquidacion: true }
    });
  }

  async listarCargos({ contratoId, usuarioId, pagina, limite, estado }) {
    const where = { contratoId, contrato: participante(usuarioId), ...(estado ? { estado } : {}) };
    const [total, items] = await this.db.$transaction([
      this.db.cargoMantenimiento.count({ where }),
      this.db.cargoMantenimiento.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { id: 'asc' }],
        skip: (pagina - 1) * limite,
        take: limite
      })
    ]);
    return { items, paginacion: paginacion(pagina, limite, total) };
  }

  async obtenerResumenArrendador(usuarioId) {
    const [propiedades, unidades, contratosActivos, cuotasPendientes, pagosPendientes] = await this.db.$transaction([
      this.db.propiedad.count({ where: { arrendadorId: usuarioId } }),
      this.db.unidadArrendable.count({ where: { propiedad: { arrendadorId: usuarioId } } }),
      this.db.contrato.count({ where: { arrendadorId: usuarioId, estado: 'ACTIVO' } }),
      this.db.cuota.count({ where: { contrato: { arrendadorId: usuarioId }, estado: { in: ['PENDIENTE', 'EN_REVISION', 'VENCIDA'] } } }),
      this.db.pago.count({ where: { cuota: { contrato: { arrendadorId: usuarioId } }, estado: 'PENDIENTE_APROBACION' } })
    ]);
    return { propiedades, unidades, contratosActivos, cuotasPendientes, pagosPendientes };
  }

  async obtenerResumenArrendatario(usuarioId) {
    const [contratosActivos, cuotasPendientes, pagosPendientes, garantias] = await this.db.$transaction([
      this.db.contrato.count({ where: { inquilinoId: usuarioId, estado: 'ACTIVO' } }),
      this.db.cuota.count({ where: { contrato: { inquilinoId: usuarioId }, estado: { in: ['PENDIENTE', 'EN_REVISION', 'VENCIDA'] } } }),
      this.db.pago.count({ where: { inquilinoId: usuarioId, estado: 'PENDIENTE_APROBACION' } }),
      this.db.garantia.count({ where: { contrato: { inquilinoId: usuarioId } } })
    ]);
    return { contratosActivos, cuotasPendientes, pagosPendientes, garantias };
  }
}
