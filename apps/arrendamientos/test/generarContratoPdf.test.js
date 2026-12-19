import test from 'node:test';
import assert from 'node:assert/strict';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { generarContratoPdf } from '../src/infraestructura/pdf/generarContratoPdf.js';

const snapshot = () => ({
  arrendador:{nombre:'Alba',apellido:'Ejemplo',tipoDocumento:'PASAPORTE',numeroIdentificacion:'TEST-001'},
  arrendatario:{nombre:'Bruno',apellido:'Prueba',tipoDocumento:'OTRO',numeroIdentificacion:'TEST-002'},
  propiedad:{direccion:'Calle de prueba 10',descripcion:'Inmueble de prueba'},
  unidad:{codigo:'A-101',tipo:'DEPARTAMENTO',descripcion:'Unidad de prueba'},
  contrato:{id:'contrato-sintetico',inicio:'2027-01-15',fin:'2028-01-15',canonMensual:'1250.50',montoGarantia:'300.00',diaVencimiento:5}
});

test('genera PDF A4 legible con partes, condiciones y paginación', async () => {
  const pdf = await generarContratoPdf(snapshot(), {emitidoEn:new Date('2026-12-19T12:00:00Z')});
  assert.ok(Buffer.isBuffer(pdf));
  assert.equal(pdf.subarray(0,5).toString(), '%PDF-');
  const documento = await getDocument({data:new Uint8Array(pdf),useSystemFonts:true}).promise;
  assert.ok(documento.numPages >= 1);
  let contenido = '';
  for(let n=1;n<=documento.numPages;n++) {
    const pagina = await documento.getPage(n);
    assert.ok(Math.abs(pagina.view[2]-595.28)<1 && Math.abs(pagina.view[3]-841.89)<1);
    contenido += ' ' + (await pagina.getTextContent()).items.map(item=>item.str).join(' ');
  }
  for(const esperado of ['BORRADOR','REVISIÓN JURÍDICA','Alba Ejemplo','TEST-001','Bruno Prueba','TEST-002','Calle de prueba 10','A-101','15/01/2027','15/01/2028','USD 1,250.50','USD 300.00','OBLIGACIONES','TERMINACIÓN','FIRMAS','Página']) assert.ok(contenido.includes(esperado), `Falta: ${esperado}`);
  await documento.destroy();
});

test('rechaza datos ausentes y fechas o importes inválidos', async () => {
  await assert.rejects(generarContratoPdf({}), {codigo:'DATOS_CONTRACTUALES_INCOMPLETOS'});
  const invalido = snapshot(); invalido.contrato.canonMensual = 'abc';
  await assert.rejects(generarContratoPdf(invalido), /Importe contractual inválido/);
  invalido.contrato.canonMensual = '10.00'; invalido.contrato.inicio = '2027-02-30';
  await assert.rejects(generarContratoPdf(invalido), /Fecha contractual inválida/);
});

test('paginas extensas mantienen encabezados finales y numeración', async () => {
  const datos = snapshot();
  datos.propiedad.descripcion = 'Descripción contractual de prueba. '.repeat(300);
  const pdf = await generarContratoPdf(datos);
  const documento = await getDocument({data:new Uint8Array(pdf),useSystemFonts:true}).promise;
  assert.ok(documento.numPages > 1);
  const ultima = await documento.getPage(documento.numPages);
  const texto = (await ultima.getTextContent()).items.map(item=>item.str).join(' ');
  assert.match(texto,/FIRMAS/);
  assert.ok(texto.includes(`Página ${documento.numPages} de ${documento.numPages}`));
  await documento.destroy();
});
