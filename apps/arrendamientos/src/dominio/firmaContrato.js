import { createHash } from 'node:crypto';
import { PNG } from 'pngjs';
import { ErrorDominio, exigir } from './errores.js';

export const CONSENTIMIENTO = Object.freeze({
  version: 'v1',
  texto: 'He revisado el PDF original y acepto expresamente sus condiciones. Confirmo que mi consentimiento se vincula a esta versión inmutable del documento mediante mi identidad autenticada. Comprendo que se trata de consentimiento electrónico trazable y no de una firma electrónica certificada.'
});

export const sha256 = contenido => createHash('sha256').update(contenido).digest('hex');
const fecha = valor => (valor instanceof Date ? valor.toISOString() : String(valor)).slice(0, 10);
const dinero = valor => {
  const [entero, decimales = ''] = String(valor).split('.');
  return `${entero}.${decimales.padEnd(2, '0')}`;
};

export function huellaTerminos(contrato) {
  return sha256(JSON.stringify([contrato.id, contrato.invitacionId, contrato.unidadId, contrato.arrendadorId,
    contrato.inquilinoId, fecha(contrato.inicio), fecha(contrato.fin), dinero(contrato.canonMensual),
    dinero(contrato.montoGarantia), contrato.diaVencimiento, contrato.versionTerminos]));
}

export function rolContractual(contrato, usuario) {
  if (contrato?.arrendadorId === usuario.id) return 'ARRENDADOR';
  if (contrato?.inquilinoId === usuario.id) return 'ARRENDATARIO';
  throw new ErrorDominio('CONTRATO_NO_ENCONTRADO', 'Contrato no encontrado.', 404);
}

export function validarConsentimiento(datos) {
  exigir(datos.consentimientoAceptado === true && datos.versionConsentimiento === CONSENTIMIENTO.version && datos.consentimiento === CONSENTIMIENTO.texto,
    'CONSENTIMIENTO_INVALIDO', 'Revise y acepte el consentimiento vigente antes de firmar.', 409);
}

export function prepararEvidencia(datos) {
  if (datos.modalidad === 'CONSENTIMIENTO_ACCESIBLE') {
    exigir(datos.confirmacionAccesible === 'ACEPTO' && !datos.imagen, 'CONSENTIMIENTO_INVALIDO', 'Confirme el consentimiento accesible.', 400);
    return { modalidad: datos.modalidad, imagen: null, firmaSha256: null, confirmacionAccesible: 'ACEPTO' };
  }
  try {
    if (datos.modalidad !== 'DIBUJADA' || typeof datos.imagen !== 'string' || datos.imagen.length > 180000) throw new Error();
    const bytes = Buffer.from(datos.imagen, 'base64');
    if (bytes.toString('base64') !== datos.imagen || bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || bytes.toString('ascii', 12, 16) !== 'IHDR') throw new Error();
    const ancho = bytes.readUInt32BE(16), alto = bytes.readUInt32BE(20);
    if (ancho < 1 || alto < 1 || ancho > 1600 || alto > 800) throw new Error();
    const png = PNG.sync.read(bytes);
    let tinta = 0;
    for (let i = 0; i < png.data.length; i += 4) {
      if (png.data[i + 3] > 64 && Math.min(png.data[i], png.data[i + 1], png.data[i + 2]) < 190) tinta++;
    }
    if (tinta < 8) throw new Error();
    // Only a static PNG raster is retained; re-encoding strips extraneous chunks.
    const imagen = PNG.sync.write({ width: ancho, height: alto, data: png.data });
    return { modalidad: datos.modalidad, imagen, firmaSha256: sha256(imagen), confirmacionAccesible: null };
  } catch {
    throw new ErrorDominio('FIRMA_DIBUJADA_INVALIDA', 'Dibuje una firma válida o utilice el consentimiento accesible.', 400);
  }
}
