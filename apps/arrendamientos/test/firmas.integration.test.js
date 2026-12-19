import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PNG } from 'pngjs';
import { PDFDocument } from 'pdf-lib';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { PrismaClient } from '../src/infraestructura/cliente-generado/index.js';
import { GestionarArrendamientos } from '../src/aplicacion/GestionarArrendamientos.js';
import { GestionarDocumentos } from '../src/aplicacion/GestionarDocumentos.js';
import { GestionarFirmas } from '../src/aplicacion/GestionarFirmas.js';
import { CONSENTIMIENTO, sha256 } from '../src/dominio/firmaContrato.js';
import { generarContratoPdf } from '../src/infraestructura/pdf/generarContratoPdf.js';
import { crearApp } from '../src/presentacion/app.js';

const url = process.env.TEST_LEASES_DATABASE_URL;
const secret = 'test-only-internal-identity-secret-firmas';
const identidad = rol => ({ id: randomUUID(), capacidades: [rol], identidadExterna: `auth0|firma-test-${randomUUID()}` });
function imagen() {
  const png = new PNG({ width: 120, height: 50 });
  png.data.fill(255);
  for (let x = 10; x < 100; x++) { const i = (Math.round(20 + 8 * Math.sin(x / 8)) * png.width + x) * 4; png.data[i] = png.data[i+1] = png.data[i+2] = 0; }
  return PNG.sync.write(png).toString('base64');
}
const datosFirma = (documento, modalidad = 'DIBUJADA') => ({
  documentoVersion: documento.version, documentoSha256: documento.sha256,
  consentimientoAceptado: true, consentimiento: CONSENTIMIENTO.texto, versionConsentimiento: CONSENTIMIENTO.version,
  modalidad, ...(modalidad === 'DIBUJADA' ? { imagen: imagen() } : { confirmacionAccesible: 'ACEPTO' })
});

async function escenario(t) {
  assert.match(url, /test/i);
  let prisma = new PrismaClient({ datasources: { db: { url } } });
  let server, gestion;
  const snapshots = { obtener: async contrato => ({ contrato,
    arrendador: { nombre: 'Ana', apellido: 'Sintética', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-A' },
    arrendatario: { nombre: 'Luis', apellido: 'Sintético', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-B' },
    propiedad: { direccion: 'Calle de prueba', descripcion: 'Casa' }, unidad: { codigo: 'A-1', tipo: 'CASA_COMPLETA' }
  }) };
  const iniciar = async () => {
    gestion = new GestionarArrendamientos({ prisma });
    server = crearApp({ gestion, documentos: new GestionarDocumentos({ prisma, snapshots }), firmas: new GestionarFirmas({ prisma }), secret }).listen(0);
    await once(server, 'listening');
  };
  async function cerrar() { if (server?.listening) await new Promise(resolve => server.close(resolve)); await prisma.$disconnect(); }
  t.after(cerrar);
  await iniciar();
  const arr = identidad('ARRENDADOR'), inq = identidad('ARRENDATARIO'), tercero = identidad('ARRENDADOR');
  async function crearContrato() {
    const unidadId = randomUUID();
    const invitacion = await prisma.invitacion.create({ data: { arrendadorId: arr.id, inquilinoId: inq.id, unidadId, estado: 'ACEPTADA', venceEn: new Date(Date.now()+86400000) } });
    return prisma.contrato.create({ data: { invitacionId: invitacion.id, arrendadorId: arr.id, inquilinoId: inq.id, unidadId, inicio: new Date('2027-01-01'), fin: new Date('2027-12-31'), canonMensual: '250', montoGarantia: '100', diaVencimiento: 5 } });
  }
  async function pedir(contrato, sufijo, method, usuario, body) {
    const path = `/api/v1/contratos/${contrato.id}/documento${sufijo}`;
    const headers = usuario ? crearCabecerasContexto({ secret, method, path, userId: usuario.id, capabilities: usuario.capacidades, externalSubject: usuario.identidadExterna, nonce: randomUUID() }) : {};
    return fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { ...headers, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  async function emitir(contrato, legado = false) {
    if (legado) {
      const contenido = await generarContratoPdf(await snapshots.obtener(await gestion.obtenerContrato(contrato.id, arr)));
      return prisma.documentoContrato.create({ data: { contratoId: contrato.id, contenido, sha256: sha256(contenido), emitidoEn: new Date() } });
    }
    const respuesta = await pedir(contrato, '', 'POST', arr);
    assert.equal(respuesta.status, 201);
    return prisma.documentoContrato.findUniqueOrThrow({ where: { contratoId: contrato.id } });
  }
  return { arr, inq, tercero, crearContrato, pedir, emitir, get prisma() { return prisma; }, get gestion() { return gestion; }, async reiniciar() { await cerrar(); prisma = new PrismaClient({ datasources: { db: { url } } }); await iniciar(); } };
}

async function codigo(respuesta, status, esperado) {
  assert.equal(respuesta.status, status);
  assert.equal((await respuesta.json()).codigo, esperado);
}

test('firma de ambas partes, controles HTTP, original inmutable y PDF final persistente', { skip: !url }, async t => {
  const s = await escenario(t), contrato = await s.crearContrato();
  const sinDocumento = { version: 1, sha256: 'a'.repeat(64) };
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.inq, datosFirma(sinDocumento)), 404, 'DOCUMENTO_NO_ENCONTRADO');
  const original = await s.emitir(contrato), datos = datosFirma(original);
  assert.equal(sha256(original.contenido), original.sha256);
  await codigo(await s.pedir(contrato, '/firmado', 'GET', s.inq), 404, 'DOCUMENTO_FIRMADO_NO_ENCONTRADO');
  await codigo(await s.pedir(contrato, '/firma', 'POST', null, datos), 401, 'CONTEXTO_INTERNO_INVALIDO');
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.tercero, datos), 404, 'CONTRATO_NO_ENCONTRADO');
  await codigo(await s.pedir(contrato, '/firmas', 'GET', s.tercero), 404, 'CONTRATO_NO_ENCONTRADO');
  await codigo(await s.pedir(contrato, '/firma', 'POST', { ...s.inq, identidadExterna: undefined }, datos), 403, 'ACCESO_DENEGADO');
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.inq, { ...datos, rol: 'ARRENDADOR' }), 400, 'DATOS_INVALIDOS');
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.inq, { ...datos, documentoSha256: 'b'.repeat(64) }), 409, 'VERSION_DOCUMENTO_INCORRECTA');
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.inq, { ...datos, documentoVersion: 2 }), 409, 'VERSION_DOCUMENTO_INCORRECTA');
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.inq, { ...datos, consentimientoAceptado: false }), 400, 'DATOS_INVALIDOS');
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.inq, { ...datos, consentimiento: 'modificado' }), 409, 'CONSENTIMIENTO_INVALIDO');
  const primera = await s.pedir(contrato, '/firma', 'POST', s.inq, datos);
  assert.equal(primera.status, 201);
  const parcial = (await primera.json()).datos;
  assert.equal(parcial.estado, 'FIRMA_PARCIAL'); assert.equal(parcial.rolActual, 'ARRENDATARIO');
  assert.equal(parcial.firmas.find(f => f.rol === 'ARRENDATARIO').estado, 'REGISTRADA');
  assert.equal(parcial.firmas.find(f => f.rol === 'ARRENDADOR').estado, 'PENDIENTE');
  assert.equal(parcial.firmado, null); assert.equal(parcial.puedeFirmar, false);
  await codigo(await s.pedir(contrato, '/firma', 'POST', s.inq, datos), 409, 'FIRMA_DUPLICADA');
  const segunda = await s.pedir(contrato, '/firma', 'POST', s.arr, datos);
  assert.equal(segunda.status, 201);
  const final = (await segunda.json()).datos;
  assert.equal(final.estado, 'FIRMADO'); assert.equal(final.firmas.filter(f => f.estado === 'REGISTRADA').length, 2);
  assert.equal((await s.prisma.contrato.findUnique({ where: { id: contrato.id } })).estado, 'PENDIENTE_ACEPTACION');
  const registros = await s.prisma.firmaDocumento.findMany({ where: { contratoId: contrato.id } });
  assert.equal(registros.length, 2);
  for (const firma of registros) {
    assert.equal(firma.documentoSha256, original.sha256); assert.equal(firma.documentoVersion, original.version);
    assert.equal(firma.consentimiento, CONSENTIMIENTO.texto); assert.equal(firma.versionConsentimiento, CONSENTIMIENTO.version);
    assert.equal(sha256(firma.imagen), firma.firmaSha256);
    assert.equal(firma.identidadExterna, firma.rol === 'ARRENDADOR' ? s.arr.identidadExterna : s.inq.identidadExterna);
  }
  await assert.rejects(s.prisma.contrato.update({ where: { id: contrato.id }, data: { canonMensual: '300.00' } }));
  await assert.rejects(s.prisma.documentoContrato.update({ where: { contratoId: contrato.id }, data: { contenido: Buffer.from('changed') } }));
  assert.equal((await s.gestion.aceptarCondiciones(contrato.id, s.inq)).estado, 'PENDIENTE_GARANTIA');
  await s.reiniciar();
  let mismoFinal;
  for (const usuario of [s.arr, s.inq]) {
    const estado = await s.pedir(contrato, '/firmas', 'GET', usuario);
    assert.equal(estado.status, 200);
    const resumen = (await estado.json()).datos;
    assert.equal(resumen.estado, 'FIRMADO'); assert.ok(resumen.firmas.every(f => !('imagen' in f) && !('identidadExterna' in f)));
    const descarga = await s.pedir(contrato, '/firmado', 'GET', usuario);
    assert.equal(descarga.status, 200); assert.equal(descarga.headers.get('cache-control'), 'private, no-store');
    assert.match(descarga.headers.get('content-disposition'), /contrato-firmado.pdf/);
    const bytes = Buffer.from(await descarga.arrayBuffer());
    assert.equal(sha256(bytes), final.firmado.sha256);
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), (await PDFDocument.load(original.contenido)).getPageCount() + 2);
    if (mismoFinal) assert.deepEqual(bytes, mismoFinal); else mismoFinal = bytes;
    const descargaOriginal = await s.pedir(contrato, '', 'GET', usuario);
    assert.deepEqual(Buffer.from(await descargaOriginal.arrayBuffer()), Buffer.from(original.contenido));
  }
  await codigo(await s.pedir(contrato, '/firmado', 'GET', s.tercero), 404, 'CONTRATO_NO_ENCONTRADO');
  assert.equal(await s.prisma.documentoFirmado.count({ where: { contratoId: contrato.id } }), 1);
});

test('firmas concurrentes y modo accesible, sin final duplicado', { skip: !url }, async t => {
  const s = await escenario(t), contrato = await s.crearContrato(), original = await s.emitir(contrato);
  const respuestas = await Promise.all([
    s.pedir(contrato, '/firma', 'POST', s.arr, datosFirma(original)),
    s.pedir(contrato, '/firma', 'POST', s.inq, datosFirma(original, 'CONSENTIMIENTO_ACCESIBLE')),
    s.pedir(contrato, '/firma', 'POST', s.arr, datosFirma(original))
  ]);
  assert.deepEqual(respuestas.map(r => r.status).sort(), [201,201,409]);
  const registros = await s.prisma.firmaDocumento.findMany({ where: { contratoId: contrato.id } });
  assert.equal(registros.length, 2);
  const accesible = registros.find(f => f.rol === 'ARRENDATARIO');
  assert.equal(accesible.imagen, null); assert.equal(accesible.firmaSha256, null); assert.equal(accesible.confirmacionAccesible, 'ACEPTO');
  const final = await s.prisma.documentoFirmado.findUniqueOrThrow({ where: { contratoId: contrato.id } });
  assert.equal(sha256(final.contenido), final.sha256);
  assert.equal(await s.prisma.documentoFirmado.count({ where: { contratoId: contrato.id } }), 1);
});

test('anulación, desactualización y renovación de contrato con firma', { skip: !url }, async t => {
  const s = await escenario(t);
  const anulado = await s.crearContrato(), docAnulado = await s.emitir(anulado);
  await s.prisma.documentoContrato.update({ where: { contratoId: anulado.id }, data: { anuladoEn: new Date() } });
  await codigo(await s.pedir(anulado, '/firma', 'POST', s.inq, datosFirma(docAnulado)), 409, 'DOCUMENTO_ANULADO');
  const cambiado = await s.crearContrato(), docCambiado = await s.emitir(cambiado);
  await s.prisma.contrato.update({ where: { id: cambiado.id }, data: { canonMensual: '300.00' } });
  await codigo(await s.pedir(cambiado, '/firma', 'POST', s.inq, datosFirma(docCambiado)), 409, 'DOCUMENTO_DESACTUALIZADO');
  const renovado = await s.crearContrato();
  await s.prisma.contrato.update({ where: { id: renovado.id }, data: { estado: 'ACTIVO' } });
  const propuesta = await s.gestion.proponerRenovacion(renovado.id, { inicio: '2027-12-31', fin: '2028-12-31', canonMensual: '260' }, s.arr);
  const docRenovado = await s.emitir(renovado);
  assert.equal((await s.pedir(renovado, '/firma', 'POST', s.inq, datosFirma(docRenovado))).status, 201);
  await assert.rejects(s.gestion.decidirRenovacion(propuesta.id, 'ACEPTADA', s.inq), { codigo: 'CONTRATO_FIRMADO_INMUTABLE' });
  await assert.rejects(s.gestion.proponerRenovacion(renovado.id, { inicio: '2027-12-31', fin: '2028-12-31', canonMensual: '260' }, s.arr), { codigo: 'CONTRATO_FIRMADO_INMUTABLE' });
  assert.equal((await s.gestion.decidirRenovacion(propuesta.id, 'RECHAZADA', s.inq)).estado, 'RECHAZADA');
});

test('PDF anteriores a la migración mantienen su hash y pueden firmarse si no se renovaron', { skip: !url }, async t => {
  const s = await escenario(t);
  const anterior = await s.crearContrato(), original = await s.emitir(anterior, true);
  assert.equal(original.huellaTerminos, null);
  assert.equal(original.version, 1);
  assert.equal((await s.pedir(anterior, '/firma', 'POST', s.inq, datosFirma(original))).status, 201);
  assert.equal((await s.pedir(anterior, '/firma', 'POST', s.arr, datosFirma(original))).status, 201);
  assert.deepEqual(Buffer.from(await (await s.pedir(anterior, '', 'GET', s.inq)).arrayBuffer()), Buffer.from(original.contenido));
  const renovado = await s.crearContrato();
  await s.prisma.contrato.update({ where: { id: renovado.id }, data: { estado: 'ACTIVO' } });
  const doc = await s.emitir(renovado, true);
  const propuesta = await s.gestion.proponerRenovacion(renovado.id, { inicio: '2027-12-31', fin: '2028-12-31', canonMensual: '260' }, s.arr);
  await s.gestion.decidirRenovacion(propuesta.id, 'ACEPTADA', s.inq);
  await codigo(await s.pedir(renovado, '/firma', 'POST', s.inq, datosFirma(doc)), 409, 'DOCUMENTO_VERSION_NO_VERIFICABLE');
});
