import { CONSENTIMIENTO, huellaTerminos, prepararEvidencia, rolContractual, sha256, validarConsentimiento } from '../dominio/firmaContrato.js';
import { exigir, ErrorDominio } from '../dominio/errores.js';
import { generarContratoFirmado } from '../infraestructura/pdf/generarContratoFirmado.js';

const roles = ['ARRENDADOR', 'ARRENDATARIO'];
const firmaPublica = { rol: true, estado: true, firmadoEn: true, modalidad: true };
const finalPublico = { sha256: true, emitidoEn: true };
const textoMotivo = {
  DOCUMENTO_ANULADO: 'El documento está anulado y no admite firmas.',
  DOCUMENTO_DESACTUALIZADO: 'Las condiciones del contrato cambiaron después de la emisión del PDF.',
  DOCUMENTO_VERSION_NO_VERIFICABLE: 'Este PDF anterior no permite verificar las condiciones tras una renovación.',
  FIRMA_DUPLICADA: 'Ya registró su consentimiento para este documento.',
  ACCESO_DENEGADO: 'La identidad autenticada no está habilitada para firmar con este rol.'
};

async function motivoDocumento(tx, contrato, documento) {
  if (documento.anuladoEn || contrato.estado === 'CANCELADO') return 'DOCUMENTO_ANULADO';
  if (documento.huellaTerminos) {
    if (huellaTerminos(contrato) !== documento.huellaTerminos) return 'DOCUMENTO_DESACTUALIZADO';
  } else {
    // Older PDFs lack a terms fingerprint. Only unrenewed contracts can be verified safely.
    const renovado = await tx.renovacion.count({ where: { contratoId: contrato.id, estado: 'ACEPTADA' } });
    if (renovado) return 'DOCUMENTO_VERSION_NO_VERIFICABLE';
  }
  return null;
}

function motivoFirmante(usuario, rol, firmas) {
  if (firmas.some(firma => firma.rol === rol)) return 'FIRMA_DUPLICADA';
  if (!usuario.identidadExterna || !usuario.capacidades.includes(rol)) return 'ACCESO_DENEGADO';
  return null;
}

function resumen(documento, rol, usuario, motivo) {
  const firmas = roles.map(rol => {
    const firma = documento.firmas.find(valor => valor.rol === rol);
    return firma ? { rol, estado: firma.estado, firmadoEn: firma.firmadoEn, modalidad: firma.modalidad } : { rol, estado: 'PENDIENTE' };
  });
  const bloqueo = motivo ?? motivoFirmante(usuario, rol, documento.firmas);
  return {
    contratoId: documento.contratoId, documentoVersion: documento.version, documentoSha256: documento.sha256,
    consentimiento: CONSENTIMIENTO, rolActual: rol, firmas, puedeFirmar: !bloqueo,
    motivo: bloqueo, mensaje: bloqueo ? textoMotivo[bloqueo] : null,
    estado: motivo === 'DOCUMENTO_ANULADO' ? 'ANULADO' : documento.firmado ? 'FIRMADO' : documento.firmas.length ? 'FIRMA_PARCIAL' : 'PENDIENTE_FIRMAS',
    firmado: documento.firmado ? { sha256: documento.firmado.sha256, emitidoEn: documento.firmado.emitidoEn } : null
  };
}

export class GestionarFirmas {
  constructor({ prisma, reloj = () => new Date() }) { Object.assign(this, { prisma, reloj }); }

  async consultar(contratoId, usuario) {
    return this.prisma.$transaction(async tx => {
      const contrato = await tx.contrato.findUnique({ where: { id: contratoId } });
      const rol = rolContractual(contrato, usuario);
      const documento = await tx.documentoContrato.findUnique({ where: { contratoId }, select: {
        contratoId: true, version: true, sha256: true, huellaTerminos: true, anuladoEn: true,
        firmas: { select: firmaPublica }, firmado: { select: finalPublico }
      } });
      exigir(documento, 'DOCUMENTO_NO_ENCONTRADO', 'Documento no emitido.', 404);
      return resumen(documento, rol, usuario, await motivoDocumento(tx, contrato, documento));
    }, { isolationLevel: 'RepeatableRead' });
  }

  async firmar(contratoId, usuario, datos) {
    return this.prisma.$transaction(async tx => {
      // Both signatures, annulment and contractual term changes serialize on the corresponding rows.
      await tx.$queryRaw`SELECT id FROM contratos WHERE id = ${contratoId}::uuid FOR UPDATE`;
      const contrato = await tx.contrato.findUnique({ where: { id: contratoId } });
      const rol = rolContractual(contrato, usuario);
      exigir(usuario.identidadExterna && usuario.capacidades.includes(rol), 'ACCESO_DENEGADO', textoMotivo.ACCESO_DENEGADO, 403);
      await tx.$queryRaw`SELECT contrato_id FROM documentos_contrato WHERE contrato_id = ${contratoId}::uuid FOR UPDATE`;
      const documento = await tx.documentoContrato.findUnique({ where: { contratoId }, include: { firmas: true, firmado: { select: finalPublico } } });
      exigir(documento, 'DOCUMENTO_NO_ENCONTRADO', 'Documento no emitido.', 404);
      const motivo = await motivoDocumento(tx, contrato, documento);
      exigir(!motivo, motivo, textoMotivo[motivo]);
      exigir(datos.documentoVersion === documento.version && datos.documentoSha256 === documento.sha256, 'VERSION_DOCUMENTO_INCORRECTA', 'El PDF o su versión no coincide. Vuelva a revisar el documento.');
      exigir(sha256(Buffer.from(documento.contenido)) === documento.sha256, 'DOCUMENTO_CORRUPTO', 'El PDF original no está disponible.', 503);
      exigir(!documento.firmas.some(firma => firma.rol === rol || firma.firmanteId === usuario.id), 'FIRMA_DUPLICADA', textoMotivo.FIRMA_DUPLICADA);
      validarConsentimiento(datos);
      const evidencia = prepararEvidencia(datos);
      const firma = await tx.firmaDocumento.create({ data: {
        contratoId, documentoVersion: documento.version, documentoSha256: documento.sha256,
        firmanteId: usuario.id, rol, identidadExterna: usuario.identidadExterna, metodoAutenticacion: 'AUTH0_HMAC_GATEWAY',
        consentimiento: CONSENTIMIENTO.texto, versionConsentimiento: CONSENTIMIENTO.version,
        firmadoEn: this.reloj(), ...evidencia
      } });
      const firmas = [...documento.firmas, firma];
      let firmado = documento.firmado;
      if (firmas.length === 2) {
        const emitidoEn = this.reloj();
        const contenido = await generarContratoFirmado(documento, firmas.sort((a, b) => roles.indexOf(a.rol) - roles.indexOf(b.rol)), emitidoEn);
        firmado = await tx.documentoFirmado.create({ data: {
          contratoId, documentoVersion: documento.version, documentoSha256: documento.sha256,
          sha256: sha256(contenido), emitidoEn, contenido
        }, select: finalPublico });
      }
      return resumen({ ...documento, firmas, firmado }, rol, usuario, null);
    }, { timeout: 20000 });
  }

  async descargar(contrato, usuario) {
    rolContractual(contrato, usuario);
    const firmado = await this.prisma.documentoFirmado.findUnique({ where: { contratoId: contrato.id } });
    exigir(firmado, 'DOCUMENTO_FIRMADO_NO_ENCONTRADO', 'El documento final aún no está disponible.', 404);
    const contenido = Buffer.from(firmado.contenido);
    if (sha256(contenido) !== firmado.sha256) throw new ErrorDominio('DOCUMENTO_CORRUPTO', 'El documento final no está disponible.', 503);
    return contenido;
  }
}
