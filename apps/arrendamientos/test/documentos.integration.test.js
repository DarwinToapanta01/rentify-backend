import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID, createHash } from 'node:crypto';
import { once } from 'node:events';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { PrismaClient } from '../src/infraestructura/cliente-generado/index.js';
import { GestionarArrendamientos } from '../src/aplicacion/GestionarArrendamientos.js';
import { GestionarDocumentos } from '../src/aplicacion/GestionarDocumentos.js';
import { crearApp } from '../src/presentacion/app.js';

const url = process.env.TEST_LEASES_DATABASE_URL;
const secret = 'test-only-context-secret-for-documents';
test('emite y persiste un PDF real, protege a las partes y conserva bytes tras reiniciar', { skip: !url }, async t => {
  assert.match(url, /test/i);
  const crearPrisma = () => new PrismaClient({ datasources: { db: { url } } });
  let prisma = crearPrisma();
  let server;
  t.after(async () => { if (server?.listening) await new Promise(resolve => server.close(resolve)); await prisma.$disconnect(); });
  const arrendadorId = randomUUID(), inquilinoId = randomUUID(), unidadId = randomUUID();
  const invitacion = await prisma.invitacion.create({ data: { arrendadorId, inquilinoId, unidadId, estado: 'ACEPTADA', venceEn: new Date(Date.now() + 86400000) } });
  const contrato = await prisma.contrato.create({ data: { invitacionId: invitacion.id, arrendadorId, inquilinoId, unidadId, inicio: new Date('2027-01-01'), fin: new Date('2027-12-31'), canonMensual: '250', montoGarantia: '100', diaVencimiento: 5 } });
  let consultas = 0;
  const snapshots = { obtener: async contrato => {
    consultas++;
    return { contrato, arrendador: { nombre: 'Ana', apellido: 'Prueba', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-A' }, arrendatario: { nombre: 'Luis', apellido: 'Prueba', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-B' }, propiedad: { direccion: 'Calle de prueba', descripcion: 'Casa' }, unidad: { codigo: 'A-1', tipo: 'CASA' } };
  } };
  async function iniciar() {
    const gestion = new GestionarArrendamientos({ prisma });
    const documentos = new GestionarDocumentos({ prisma, snapshots });
    server = crearApp({ gestion, secret, documentos }).listen(0);
    await once(server, 'listening');
  }
  const path = `/api/v1/contratos/${contrato.id}/documento`;
  const pedir = (method, userId, capabilities = ['ARRENDADOR']) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: crearCabecerasContexto({ secret, method, path, userId, capabilities, nonce: randomUUID() }) });
  await iniciar();
  assert.equal((await pedir('GET', inquilinoId, ['ARRENDATARIO'])).status, 404);
  assert.equal((await pedir('POST', inquilinoId, ['ARRENDATARIO'])).status, 403);
  const tercero = randomUUID();
  assert.equal((await pedir('POST', tercero)).status, 404);
  assert.equal((await pedir('GET', tercero)).status, 404);
  const emisiones = await Promise.all([pedir('POST', arrendadorId), pedir('POST', arrendadorId)]);
  for (const respuesta of emisiones) assert.equal(respuesta.status, 201);
  const [primero, segundo] = await Promise.all(emisiones.map(r => r.json()));
  assert.deepEqual(primero, segundo);
  const registrado = await prisma.documentoContrato.findUniqueOrThrow({ where: { contratoId: contrato.id } });
  const pdf = Buffer.from(registrado.contenido);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.equal(createHash('sha256').update(pdf).digest('hex'), primero.datos.sha256);
  assert.equal(await prisma.documentoContrato.count({ where: { contratoId: contrato.id } }), 1);
  const antes = consultas;
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
  prisma = crearPrisma();
  await iniciar();
  for (const [id, rol] of [[arrendadorId, 'ARRENDADOR'], [inquilinoId, 'ARRENDATARIO']]) {
    const respuesta = await pedir('GET', id, [rol]);
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await respuesta.arrayBuffer()), pdf);
  }
  assert.deepEqual(await (await pedir('POST', arrendadorId)).json(), primero);
  assert.equal(consultas, antes);
});
