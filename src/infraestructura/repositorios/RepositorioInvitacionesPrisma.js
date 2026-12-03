import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { InvitacionArrendamiento } from '../../dominio/entidades/InvitacionArrendamiento.js';
import { RepositorioInvitaciones } from '../../aplicacion/puertos/RepositorioInvitaciones.js';

const incluir = {
  unidad: { select: { id: true, codigo: true, tipo: true, propiedadId: true, propiedad: { select: { id: true, nombre: true } } } },
  arrendador: { select: { id: true, nombre: true, apellido: true, correo: true } }
};

function mapear(datos) {
  if (!datos) return null;
  const invitacion = new InvitacionArrendamiento(datos);
  invitacion.unidad = datos.unidad;
  invitacion.arrendador = datos.arrendador;
  invitacion.ultimoIntentoEnvio = datos.ultimoIntentoEnvio;
  invitacion.enviadoEn = datos.enviadoEn;
  invitacion.errorUltimoEnvio = datos.errorUltimoEnvio;
  invitacion.actualizadoEn = datos.actualizadoEn;
  invitacion.contratoId = datos.contratoId;
  return invitacion;
}

export class RepositorioInvitacionesPrisma extends RepositorioInvitaciones {
  constructor(prisma) {
    super();
    this.db = prisma;
  }

  async crearReservando(invitacion, ahora, { despuesDeCrear } = {}) {
    for (let intento = 0; intento < 3; intento += 1) {
      try {
        const datos = await this.db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${invitacion.unidadId}))::text AS bloqueo`;
          await tx.invitacion.updateMany({
            where: { unidadId: invitacion.unidadId, estado: 'PENDIENTE', venceEn: { lte: ahora } },
            data: { estado: 'EXPIRADA', claveReserva: null }
          });
          const unidad = await tx.unidadArrendable.findFirst({
            where: { id: invitacion.unidadId, propiedad: { arrendadorId: invitacion.arrendadorId } },
            select: { id: true, habilitada: true }
          });
          if (!unidad) throw new ErrorDominio('UNIDAD_NO_ENCONTRADA', 'La unidad no existe o no pertenece al arrendador.');
          if (!unidad.habilitada) throw new ErrorDominio('UNIDAD_NO_DISPONIBLE', 'La unidad está deshabilitada.');

          const contratosIncompatibles = await tx.contrato.count({
            where: { unidadId: invitacion.unidadId, estado: { in: ['PENDIENTE_ACEPTACION', 'PENDIENTE_GARANTIA', 'ACTIVO'] } }
          });
          if (contratosIncompatibles) throw new ErrorDominio('UNIDAD_CON_CONTRATO_VIGENTE', 'La unidad tiene un contrato incompatible.');
          const pendiente = await tx.invitacion.findFirst({ where: { unidadId: invitacion.unidadId, estado: 'PENDIENTE' }, select: { id: true } });
          if (pendiente) throw new ErrorDominio('INVITACION_DUPLICADA', 'La unidad ya tiene una invitación pendiente.');

          const creada = await tx.invitacion.create({
            data: {
              unidadId: invitacion.unidadId,
              arrendadorId: invitacion.arrendadorId,
              nombreDestinatario: invitacion.nombreDestinatario,
              apellidoDestinatario: invitacion.apellidoDestinatario,
              correo: invitacion.correo,
              celular: invitacion.celular,
              hashToken: invitacion.hashToken,
              claveReserva: invitacion.unidadId,
              venceEn: invitacion.venceEn
            },
            include: incluir
          });
          if (despuesDeCrear) await despuesDeCrear(mapear(creada), tx);
          return creada;
        }, { isolationLevel: 'Serializable' });
        return mapear(datos);
      } catch (error) {
        if (error instanceof ErrorDominio) throw error;
        if (error?.code === 'P2002') throw new ErrorDominio('INVITACION_DUPLICADA', 'La unidad ya tiene una invitación pendiente.');
        if (error?.code === 'P2034' && intento < 2) continue;
        throw error;
      }
    }
    throw new Error('No fue posible reservar la unidad.');
  }

  async buscarPorHashToken(hashToken) {
    return mapear(await this.db.invitacion.findUnique({ where: { hashToken }, include: incluir }));
  }

  async buscarPropia(id, arrendadorId) {
    return mapear(await this.db.invitacion.findFirst({ where: { id, arrendadorId }, include: incluir }));
  }

  async listarPorArrendador(arrendadorId) {
    const filas = await this.db.invitacion.findMany({ where: { arrendadorId }, include: incluir, orderBy: { creadoEn: 'desc' } });
    return filas.map(mapear);
  }

  async listarPorDestinatario(destinatarioId, correo) {
    const filas = await this.db.invitacion.findMany({
      where: { OR: [{ destinatarioId }, { correo }] },
      include: incluir,
      orderBy: { creadoEn: 'desc' }
    });
    return filas.map(mapear);
  }

  async finalizarPendiente(invitacion) {
    const data = { estado: invitacion.estado, claveReserva: null };
    if (invitacion.estado === 'ACEPTADA') Object.assign(data, { destinatarioId: invitacion.destinatarioId, aceptadaEn: invitacion.aceptadaEn });
    if (invitacion.estado === 'RECHAZADA') Object.assign(data, { destinatarioId: invitacion.destinatarioId, rechazadaEn: invitacion.rechazadaEn });
    if (invitacion.estado === 'CANCELADA') data.canceladaEn = invitacion.canceladaEn;
    const resultado = await this.db.invitacion.updateMany({ where: { id: invitacion.id, estado: 'PENDIENTE' }, data });
    return resultado.count ? this.buscarPorHashToken(invitacion.hashToken) : null;
  }

  async expirarPendiente(id, _ahora) {
    return this.db.invitacion.updateMany({ where: { id, estado: 'PENDIENTE' }, data: { estado: 'EXPIRADA', claveReserva: null } });
  }

  async renovarTokenPendiente(invitacion) {
    const resultado = await this.db.invitacion.updateMany({
      where: { id: invitacion.id, arrendadorId: invitacion.arrendadorId, estado: 'PENDIENTE' },
      data: { hashToken: invitacion.hashToken, venceEn: invitacion.venceEn, estadoEnvio: 'PENDIENTE', errorUltimoEnvio: null }
    });
    return resultado.count ? this.buscarPorHashToken(invitacion.hashToken) : null;
  }

  async registrarResultadoEnvio(id, resultado, ahora) {
    const datos = await this.db.invitacion.update({
      where: { id },
      data: {
        intentosEnvio: { increment: 1 },
        ultimoIntentoEnvio: ahora,
        estadoEnvio: resultado.exito ? 'ENVIADO' : 'FALLIDO',
        enviadoEn: resultado.exito ? ahora : undefined,
        errorUltimoEnvio: resultado.exito ? null : resultado.error
      },
      include: incluir
    });
    return mapear(datos);
  }
}
