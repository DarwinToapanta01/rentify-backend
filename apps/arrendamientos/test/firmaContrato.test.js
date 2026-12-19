import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { generarContratoPdf } from '../src/infraestructura/pdf/generarContratoPdf.js';
import { generarContratoFirmado } from '../src/infraestructura/pdf/generarContratoFirmado.js';
import { CONSENTIMIENTO, prepararEvidencia, sha256, validarConsentimiento } from '../src/dominio/firmaContrato.js';

const png = new PNG({ width: 120, height: 50 });
png.data.fill(255);
const blanco = PNG.sync.write(png).toString('base64');
for(let x=10;x<100;x++){ const i=(20*png.width+x)*4; png.data[i]=png.data[i+1]=png.data[i+2]=0; }
const imagen = PNG.sync.write(png).toString('base64');

test('valida raster dibujado y consentimiento accesible sin fabricar imagen', () => {
  assert.throws(() => prepararEvidencia({modalidad:'DIBUJADA',imagen:blanco}), {codigo:'FIRMA_DIBUJADA_INVALIDA'});
  assert.throws(() => prepararEvidencia({modalidad:'DIBUJADA',imagen:'invalid'}), {codigo:'FIRMA_DIBUJADA_INVALIDA'});
  const evidencia = prepararEvidencia({modalidad:'DIBUJADA',imagen});
  assert.equal(sha256(evidencia.imagen), evidencia.firmaSha256);
  assert.equal(evidencia.confirmacionAccesible, null);
  assert.deepEqual(prepararEvidencia({modalidad:'CONSENTIMIENTO_ACCESIBLE',confirmacionAccesible:'ACEPTO'}), {modalidad:'CONSENTIMIENTO_ACCESIBLE',imagen:null,firmaSha256:null,confirmacionAccesible:'ACEPTO'});
  assert.throws(() => prepararEvidencia({modalidad:'CONSENTIMIENTO_ACCESIBLE',confirmacionAccesible:'ACEPTO',imagen}), {codigo:'CONSENTIMIENTO_INVALIDO'});
  assert.throws(() => validarConsentimiento({consentimientoAceptado:false,versionConsentimiento:CONSENTIMIENTO.version,consentimiento:CONSENTIMIENTO.texto}), {codigo:'CONSENTIMIENTO_INVALIDO'});
});

test('PDF final conserva las páginas originales e identifica las dos evidencias y su modalidad', async () => {
  const contrato = {id:'contrato-sintetico',inicio:'2027-01-01',fin:'2027-12-31',canonMensual:'250.00',montoGarantia:'100.00',diaVencimiento:5};
  const original = await generarContratoPdf({contrato,arrendador:{nombre:'Ana',apellido:'Prueba',tipoDocumento:'PASAPORTE',numeroIdentificacion:'TEST-A'},arrendatario:{nombre:'Luis',apellido:'Prueba',tipoDocumento:'PASAPORTE',numeroIdentificacion:'TEST-B'},propiedad:{direccion:'Calle ficticia',descripcion:'Casa'},unidad:{codigo:'A-1',tipo:'CASA_COMPLETA'}});
  const hash = sha256(original), firmadoEn = new Date('2026-12-19T18:00:00Z');
  const documento = {contratoId:contrato.id,version:1,sha256:hash,contenido:original};
  const base = {documentoVersion:1,documentoSha256:hash,consentimiento:CONSENTIMIENTO.texto,versionConsentimiento:CONSENTIMIENTO.version,firmadoEn};
  const firmas = [
    {...base,rol:'ARRENDADOR',firmanteId:'00000000-0000-4000-8000-000000000001',...prepararEvidencia({modalidad:'DIBUJADA',imagen})},
    {...base,rol:'ARRENDATARIO',firmanteId:'00000000-0000-4000-8000-000000000002',...prepararEvidencia({modalidad:'CONSENTIMIENTO_ACCESIBLE',confirmacionAccesible:'ACEPTO'})}
  ];
  const pdf = await generarContratoFirmado(documento,firmas,firmadoEn);
  assert.equal(sha256(original),hash);
  const fuente = await getDocument({data:new Uint8Array(original),useSystemFonts:true}).promise;
  const final = await getDocument({data:new Uint8Array(pdf),useSystemFonts:true}).promise;
  const texto = async (documento,pagina) => (await (await documento.getPage(pagina)).getTextContent()).items.map(item=>item.str).join(' ');
  assert.equal(final.numPages,fuente.numPages+2);
  for(let n=1;n<=fuente.numPages;n++)assert.equal(await texto(final,n),await texto(fuente,n));
  const anexos=await texto(final,fuente.numPages+1)+' '+await texto(final,fuente.numPages+2);
  for(const esperado of [hash,'Arrendador','Arrendatario','2026-12-19T18:00:00.000Z','Firma manuscrita dibujada','Consentimiento accesible','ACEPTO','No constituye firma electrónica certificada',firmas[0].firmaSha256])assert.ok(anexos.includes(esperado),esperado);
  await fuente.destroy();await final.destroy();
  await assert.rejects(generarContratoFirmado(documento,[firmas[0]],firmadoEn), {codigo:'FIRMAS_INCOMPLETAS'});
});
