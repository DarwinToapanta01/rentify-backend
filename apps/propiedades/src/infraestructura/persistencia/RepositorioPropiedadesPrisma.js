import { RepositorioPropiedades } from '../../aplicacion/puertos/RepositorioPropiedades.js';

export class RepositorioPropiedadesPrisma extends RepositorioPropiedades {
  constructor(prisma) { super(); this.prisma = prisma; }
  crear(propiedad) {
    return this.prisma.propiedad.create({ data: { propietarioId: propiedad.propietarioId, nombre: propiedad.nombre,
      tipo: propiedad.tipo, direccion: propiedad.direccion, descripcion: propiedad.descripcion } });
  }
  listarPorPropietario(propietarioId) {
    return this.prisma.propiedad.findMany({ where: { propietarioId }, include: { _count: { select: { unidades: true } } },
      orderBy: { creadoEn: 'desc' } });
  }
  buscarPropia(id, propietarioId) { return this.prisma.propiedad.findFirst({ where: { id, propietarioId } }); }
  async actualizarPropia(id, propietarioId, cambios) {
    const resultado = await this.prisma.propiedad.updateMany({ where: { id, propietarioId }, data: cambios });
    return resultado.count ? this.buscarPropia(id, propietarioId) : null;
  }
  crearUnidades(propiedadId, unidades) {
    return this.prisma.$transaction(async (tx) => {
      const codigos = unidades.map(({ codigo }) => codigo);
      const existentes = await tx.unidadArrendable.findMany({ where: { propiedadId, codigo: { in: codigos } }, select: { codigo: true } });
      if (existentes.length) { const error = new Error('CODIGO_DUPLICADO'); error.code = 'P2002'; throw error; }
      await tx.unidadArrendable.createMany({ data: unidades.map((unidad) => ({ propiedadId, codigo: unidad.codigo,
        tipo: unidad.tipo, piso: unidad.piso, descripcion: unidad.descripcion, canonBase: unidad.canonBase,
        habilitada: unidad.habilitada })) });
      return tx.unidadArrendable.findMany({ where: { propiedadId, codigo: { in: codigos } }, orderBy: { codigo: 'asc' } });
    });
  }
  listarUnidades(propiedadId) { return this.prisma.unidadArrendable.findMany({ where: { propiedadId }, orderBy: { codigo: 'asc' } }); }
  buscarUnidadPropia(id, propietarioId) {
    return this.prisma.unidadArrendable.findFirst({ where: { id, propiedad: { propietarioId } } });
  }
  async actualizarUnidadPropia(id, propietarioId, cambios) {
    const resultado = await this.prisma.unidadArrendable.updateMany({ where: { id, propiedad: { propietarioId } }, data: cambios });
    return resultado.count ? this.buscarUnidadPropia(id, propietarioId) : null;
  }
}
