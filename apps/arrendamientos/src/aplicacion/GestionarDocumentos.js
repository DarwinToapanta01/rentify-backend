import { createHash } from 'node:crypto';
import { ErrorDominio, exigir } from '../dominio/errores.js';
import { generarContratoPdf } from '../infraestructura/pdf/generarContratoPdf.js';
import { huellaTerminos } from '../dominio/firmaContrato.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const metadatos = ({ contratoId, sha256, emitidoEn, version }) => ({ contratoId, sha256, emitidoEn, version });

export class GestionarDocumentos {
  constructor({ prisma, snapshots, reloj = () => new Date() }) {
    Object.assign(this, { prisma, snapshots, reloj });
  }
  async generar(contrato, usuario) {
    exigir(contrato.arrendadorId === usuario.id && usuario.capacidades.includes('ARRENDADOR'), 'ACCESO_DENEGADO', 'Solo el arrendador puede emitir el documento.', 403);
    const where = { contratoId: contrato.id };
    const previo = await this.prisma.documentoContrato.findUnique({ where });
    if (previo) return metadatos(previo);
    const snapshot = await this.snapshots.obtener(contrato, usuario);
    const emitidoEn = this.reloj();
    const contenido = await generarContratoPdf(snapshot, { emitidoEn });
    try {
      return metadatos(await this.prisma.documentoContrato.create({ data: { ...where, emitidoEn, sha256: hash(contenido), contenido, huellaTerminos: huellaTerminos(contrato) } }));
    } catch (error) {
      if (error.code !== 'P2002') throw error;
      return metadatos(await this.prisma.documentoContrato.findUniqueOrThrow({ where }));
    }
  }
  async descargar(contrato, usuario) {
    exigir([contrato.arrendadorId, contrato.inquilinoId].includes(usuario.id), 'CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.', 404);
    const documento = await this.prisma.documentoContrato.findUnique({ where: { contratoId: contrato.id } });
    exigir(documento, 'DOCUMENTO_NO_ENCONTRADO', 'Documento no emitido.', 404);
    const contenido = Buffer.from(documento.contenido);
    if (hash(contenido) !== documento.sha256) throw new ErrorDominio('DOCUMENTO_CORRUPTO', 'Documento no disponible.', 503);
    return contenido;
  }
}
