import PDFKit from 'pdfkit';
import { PDFDocument } from 'pdf-lib';
import { sha256 } from '../../dominio/firmaContrato.js';
import { exigir } from '../../dominio/errores.js';

async function generarAnexo(documento, firmas, emitidoEn) {
  const pdf = new PDFKit({ size: 'A4', margin: 52, info: { Title: 'Evidencias de consentimiento contractual', Author: 'Rentify' } });
  const partes = [];
  const terminado = new Promise((resolve, reject) => {
    pdf.on('data', parte => partes.push(parte));
    pdf.once('end', () => resolve(Buffer.concat(partes)));
    pdf.once('error', reject);
  });
  firmas.forEach((firma, indice) => {
    if (indice) pdf.addPage();
    pdf.font('Helvetica-Bold').fontSize(17).fillColor('#172027').text('Evidencia de consentimiento contractual');
    pdf.moveDown(0.5).font('Helvetica').fontSize(10).fillColor('#047857').text('Consentimiento electrónico trazable · No constituye firma electrónica certificada.');
    pdf.moveDown().fillColor('#172027').text(`Contrato: ${documento.contratoId}\nVersión del PDF original: ${documento.version}\nSHA-256 original: ${documento.sha256}\nCopia final emitida: ${emitidoEn.toISOString()}`);
    pdf.moveDown().font('Helvetica-Bold').fontSize(13).text(firma.rol === 'ARRENDADOR' ? 'Arrendador' : 'Arrendatario');
    pdf.font('Helvetica').fontSize(10).text(`Identificador autenticado del firmante: ${firma.firmanteId}\nIdentificación contractual: véase la sección de partes del PDF original.\nConsentimiento registrado: ${firma.firmadoEn.toISOString()}\nVersión del consentimiento: ${firma.versionConsentimiento}\nAutenticación: Auth0 / contexto interno HMAC.`);
    pdf.moveDown().font('Helvetica-Bold').text('Consentimiento registrado');
    pdf.font('Helvetica').text(firma.consentimiento);
    pdf.moveDown().font('Helvetica-Bold').text(firma.modalidad === 'DIBUJADA' ? 'Firma manuscrita dibujada' : 'Consentimiento accesible');
    pdf.font('Helvetica');
    if (firma.modalidad === 'DIBUJADA') {
      const imagen = Buffer.from(firma.imagen);
      exigir(sha256(imagen) === firma.firmaSha256, 'EVIDENCIA_CORRUPTA', 'La evidencia de firma no está disponible.', 503);
      pdf.image(imagen, { fit: [440, 155], align: 'center' });
      pdf.moveDown().text(`SHA-256 de la imagen: ${firma.firmaSha256}`);
    } else {
      pdf.text('Confirmación textual expresa: ACEPTO. Modalidad accesible sin imagen manuscrita.');
    }
    pdf.moveDown().font('Helvetica').fontSize(9).fillColor('#64748B').text('El PDF original se conserva de forma independiente con su SHA-256. Esta página registra la evidencia asociada a esa versión.');
  });
  pdf.end();
  return terminado;
}

export async function generarContratoFirmado(documento, firmas, emitidoEn) {
  const original = Buffer.from(documento.contenido);
  exigir(sha256(original) === documento.sha256, 'DOCUMENTO_CORRUPTO', 'El PDF original no está disponible.', 503);
  exigir(firmas.length === 2 && new Set(firmas.map(firma => firma.rol)).size === 2 && firmas.every(firma => firma.documentoVersion === documento.version && firma.documentoSha256 === documento.sha256),
    'FIRMAS_INCOMPLETAS', 'Se requieren las dos evidencias de la misma versión.');
  const anexo = await generarAnexo(documento, firmas, emitidoEn);
  const final = await PDFDocument.load(original, { updateMetadata: false });
  const evidencias = await PDFDocument.load(anexo);
  const paginas = await final.copyPages(evidencias, evidencias.getPageIndices());
  for (const pagina of paginas) final.addPage(pagina);
  final.setTitle('Contrato de arrendamiento con evidencias de consentimiento');
  return Buffer.from(await final.save());
}
