import { RepositorioUsuarios } from '../../aplicacion/puertos/RepositorioUsuarios.js';
import { Usuario } from '../../dominio/entidades/Usuario.js';
import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';

export class RepositorioUsuariosPrisma extends RepositorioUsuarios {
  constructor(prisma) {
    super();
    this.db = prisma;
  }

  async buscarPorIdentidadExterna(identidadExterna) {
    const datos = await this.db.usuario.findUnique({ where: { identidadExterna } });
    return datos ? new Usuario(datos) : null;
  }

  async buscarPorId(id) {
    const datos = await this.db.usuario.findUnique({ where: { id } });
    return datos ? new Usuario(datos) : null;
  }

  async registrarAutenticado(usuario) {
    try {
      return await this.db.$transaction(async (tx) => {
        const claves = [`identidad:${usuario.identidadExterna}`, `correo:${usuario.correo}`].sort();
        for (const clave of claves) {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${clave}))::text AS bloqueo`;
        }
        const vinculada = await tx.usuario.findUnique({ where: { identidadExterna: usuario.identidadExterna } });
        if (vinculada) return new Usuario(vinculada);

        const mismoCorreo = await tx.usuario.findUnique({ where: { correo: usuario.correo } });
        if (mismoCorreo) {
          throw new ErrorDominio('CORREO_VINCULADO', 'El correo ya pertenece a otra identidad. Use un procedimiento seguro de vinculación de cuentas.');
        }
        const creada = await tx.usuario.create({
          data: {
            id: usuario.id,
            identidadExterna: usuario.identidadExterna,
            nombre: usuario.nombre,
            apellido: usuario.apellido,
            correo: usuario.correo,
            celular: usuario.celular,
            rol: usuario.rol,
            capacidades: usuario.capacidades
          }
        });
        return new Usuario(creada);
      });
    } catch (error) {
      if (error instanceof ErrorDominio) throw error;
      if (error?.code === 'P2002') {
        const vinculada = await this.buscarPorIdentidadExterna(usuario.identidadExterna);
        if (vinculada) return vinculada;
        throw new ErrorDominio('CORREO_VINCULADO', 'El correo ya pertenece a otra identidad. Use un procedimiento seguro de vinculación de cuentas.');
      }
      throw error;
    }
  }

  async actualizarPerfil(usuario) {
    const datos = await this.db.usuario.update({
      where: { id: usuario.id },
      data: { nombre: usuario.nombre, apellido: usuario.apellido, celular: usuario.celular }
    });
    return new Usuario(datos);
  }
}
