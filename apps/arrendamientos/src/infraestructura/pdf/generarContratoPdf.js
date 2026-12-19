import PDFDocument from 'pdfkit';
import { validarSnapshotContrato } from '../../dominio/snapshotContrato.js';

const fecha = valor => {
  const texto = valor instanceof Date ? valor.toISOString() : String(valor);
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(texto);
  if (!match) throw new TypeError('Fecha contractual inválida');
  const [, year, month, day] = match;
  const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== `${year}-${month}-${day}`) throw new TypeError('Fecha contractual inválida');
  return `${day}/${month}/${year}`;
};
const dinero = valor => {
  const texto = String(valor);
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(texto)) throw new TypeError('Importe contractual inválido');
  const [entero, decimal=''] = texto.split('.');
  return `USD ${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decimal.padEnd(2, '0')}`;
};

/** Genera un borrador PDF sin consultar redes ni registrar datos personales. */
export async function generarContratoPdf(snapshot, { emitidoEn = new Date() } = {}) {
  const { arrendador, arrendatario, propiedad, unidad, contrato } = validarSnapshotContrato(snapshot);
  const inicio = fecha(contrato.inicio), fin = fecha(contrato.fin), emision = fecha(emitidoEn);
  const canon = dinero(contrato.canonMensual), garantia = dinero(contrato.montoGarantia);
  if (!Number.isInteger(Number(contrato.diaVencimiento)) || Number(contrato.diaVencimiento) < 1 || Number(contrato.diaVencimiento) > 28) throw new TypeError('Día de vencimiento inválido');
  const doc = new PDFDocument({ size:'A4', margins:{top:58,bottom:64,left:58,right:58}, bufferPages:true, info:{Title:'Borrador de contrato de arrendamiento',Author:'Rentify'} });
  const partes = [];
  const terminado = new Promise((resolve, reject) => { doc.on('data', chunk => partes.push(chunk)); doc.once('end', () => resolve(Buffer.concat(partes))); doc.once('error', reject); });
  const titulo = texto => { doc.moveDown(0.8).font('Helvetica-Bold').fontSize(11).fillColor('#047857').text(texto, {continued:false}); doc.moveDown(0.25).font('Helvetica').fontSize(10).fillColor('#1E293B'); };
  const persona = p => `${p.nombre} ${p.apellido}, ${p.tipoDocumento}: ${p.numeroIdentificacion}`;
  doc.font('Helvetica-Bold').fontSize(17).fillColor('#172027').text('BORRADOR DE CONTRATO DE ARRENDAMIENTO', {align:'center'});
  doc.moveDown(0.5).fontSize(10).fillColor('#9A3412').text('PENDIENTE DE REVISIÓN JURÍDICA ANTES DE SU USO REAL', {align:'center'});
  doc.moveDown().font('Helvetica').fontSize(10).fillColor('#1E293B').text(`Contrato: ${contrato.id}\nFecha de emisión: ${emision}`);
  titulo('1. PARTES');
  doc.text(`Arrendador: ${persona(arrendador)}.\nArrendatario: ${persona(arrendatario)}.`);
  titulo('2. INMUEBLE Y OBJETO');
  doc.text(`El presente borrador se refiere al arrendamiento del inmueble ubicado en ${propiedad.direccion}. Descripción: ${propiedad.descripcion}. Unidad ${unidad.codigo}, tipo ${String(unidad.tipo).replaceAll('_',' ')}${unidad.descripcion ? `; descripción: ${unidad.descripcion}` : ''}.`);
  titulo('3. VIGENCIA');
  doc.text(`El período contractual se extiende desde ${inicio} hasta ${fin}, conforme a las condiciones acordadas entre las partes.`);
  titulo('4. CANON, VENCIMIENTO Y GARANTÍA');
  doc.text(`El canon mensual registrado es ${canon}. El vencimiento corresponde al día ${contrato.diaVencimiento} de cada mes. La garantía acordada es ${garantia}. ${contrato.condicionesPago ? `Condiciones de pago registradas: ${contrato.condicionesPago}.` : 'La forma de pago debe acordarse y documentarse por las partes.'}`);
  titulo('5. DERECHOS Y OBLIGACIONES');
  doc.text('Las partes deberán revisar y acordar expresamente las obligaciones de entrega, uso, conservación y restitución del inmueble, así como los derechos y responsabilidades aplicables. Esta sección requiere revisión jurídica y completarse antes de su uso real.');
  titulo('6. TERMINACIÓN Y ANEXOS');
  doc.text('Las causales, procedimiento y efectos de terminación, así como los anexos que correspondan, deberán ser acordados por las partes y revisados jurídicamente antes de utilizar este borrador.');
  titulo('7. FIRMAS');
  doc.text('Espacios reservados para las firmas de ambas partes; este documento no contiene firmas generadas automáticamente.');
  doc.moveDown(2).text('______________________________', {continued:false}).text('Arrendador');
  doc.moveDown(2).text('______________________________', {continued:false}).text('Arrendatario');
  const paginas = doc.bufferedPageRange();
  for (let i = paginas.start; i < paginas.start + paginas.count; i++) {
    doc.switchToPage(i);
    const margenInferior = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor('#64748B').text(`Borrador sujeto a revisión jurídica · Página ${i + 1} de ${paginas.count}`, doc.page.margins.left, doc.page.height - 42, {width:doc.page.width - doc.page.margins.left - doc.page.margins.right, align:'center',lineBreak:false});
    doc.page.margins.bottom = margenInferior;
  }
  doc.end();
  return terminado;
}
