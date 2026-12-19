import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID, createHash } from 'node:crypto';
import { once } from 'node:events';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { PrismaClient } from '../src/infraestructura/cliente-generado/index.js';
import { GestionarArrendamientos } from '../src/aplicacion/GestionarArrendamientos.js';
import { GestionarDocumentos } from '../src/aplicacion/GestionarDocumentos.js';
import { ObtenerSnapshotsContrato } from '../src/infraestructura/ObtenerSnapshotsContrato.js';
import { crearApp } from '../src/presentacion/app.js';

const { TEST_LEASES_DATABASE_URL: url, TEST_CONTRACT_USERS_URL: usuariosUrl, TEST_CONTRACT_PROPERTIES_URL: propiedadesUrl, INTERNAL_IDENTITY_SECRET: secret, CONTRACT_SERVICE_SECRET: serviceSecret, IDENTITY_UUID_NAMESPACE: namespace } = process.env;

test('genera mediante los snapshots reales de Usuarios y Propiedades', { skip: !url || !usuariosUrl || !propiedadesUrl }, async t => {
  assert.match(url, /test/i);
  assert.match(usuariosUrl, /test/i);
  assert.match(propiedadesUrl, /test/i);
  const { uuidIdentidad } = await import('../../api-gateway/src/identidad.js');
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  let server;
  t.after(async () => { if (server?.listening) await new Promise(resolve => server.close(resolve)); await prisma.$disconnect(); });
  const parte = rol => { const subject = `auth0|contract-test-${randomUUID()}`; return { id: uuidIdentidad(subject, namespace), subject, rol }; };
  const arr = parte('ARRENDADOR'), inq = parte('ARRENDATARIO');
  async function solicitar(base, path, method, parte, body) {
    const headers = crearCabecerasContexto({ secret, method, path, userId: parte.id, capabilities: [parte.rol], externalSubject: parte.subject, nonce: randomUUID() });
    const response = await fetch(base + path, { method, headers: { ...headers, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return response;
  }
  for (const [parte, nombre, numero] of [[arr, 'Ana', 'TEST-A'], [inq, 'Luis', 'TEST-B']]) {
    assert.equal((await solicitar(usuariosUrl, '/api/v1/usuarios/me', 'PATCH', parte, { nombre, apellido: 'Prueba' })).status, 200);
    const perfil = await solicitar(usuariosUrl, '/api/v1/usuarios/me/perfil-contractual', 'PATCH', parte, { tipo_documento: 'PASAPORTE', numero_identificacion: numero, pais_emisor: 'EC', domicilio: 'Calle de prueba', ciudad: 'Quito', provincia: 'Pichincha', pais: 'EC' });
    assert.equal(perfil.status, 200);
    assert.equal((await perfil.json()).completo, true);
  }
  const propiedad = await solicitar(propiedadesUrl, '/api/v1/propiedades', 'POST', arr, { nombre: 'Casa de prueba', tipo: 'CASA', direccion: 'Calle de prueba', descripcion: 'Casa de prueba' });
  assert.equal(propiedad.status, 201);
  const propiedadId = (await propiedad.json()).datos.id;
  const unidades = await solicitar(propiedadesUrl, `/api/v1/propiedades/${propiedadId}/unidades`, 'POST', arr, { unidades: [{ codigo: 'A-1', tipo: 'CASA_COMPLETA', canonBase: '250.00' }] });
  assert.equal(unidades.status, 201);
  const unidadId = (await unidades.json()).datos[0].id;
  const invitacion = await prisma.invitacion.create({ data: { arrendadorId: arr.id, inquilinoId: inq.id, unidadId, estado: 'ACEPTADA', venceEn: new Date(Date.now() + 86400000) } });
  const contrato = await prisma.contrato.create({ data: { invitacionId: invitacion.id, arrendadorId: arr.id, inquilinoId: inq.id, unidadId, inicio: new Date('2027-01-01'), fin: new Date('2027-12-31'), canonMensual: '250', montoGarantia: '100', diaVencimiento: 5 } });
  const snapshots = new ObtenerSnapshotsContrato({ usuariosUrl, propiedadesUrl, secret: serviceSecret });
  const snapshot = await snapshots.obtener(contrato);
  assert.equal(snapshot.arrendador.numeroIdentificacion, 'TEST-A');
  assert.equal(snapshot.arrendatario.numeroIdentificacion, 'TEST-B');
  assert.equal(snapshot.propiedad.direccion, 'Calle de prueba');
  assert.equal(snapshot.unidad.codigo, 'A-1');
  server = crearApp({ gestion: new GestionarArrendamientos({ prisma }), secret, documentos: new GestionarDocumentos({ prisma, snapshots }) }).listen(0);
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`, path = `/api/v1/contratos/${contrato.id}/documento`;
  const emitido = await solicitar(base, path, 'POST', arr);
  assert.equal(emitido.status, 201);
  const { datos } = await emitido.json();
  const respuesta = await solicitar(base, path, 'GET', inq);
  assert.equal(respuesta.status, 200);
  const pdf = Buffer.from(await respuesta.arrayBuffer());
  assert.equal(pdf.subarray(0,5).toString(), '%PDF-');
  assert.equal(createHash('sha256').update(pdf).digest('hex'), datos.sha256);
  assert.deepEqual(Buffer.from((await prisma.documentoContrato.findUniqueOrThrow({ where: { contratoId: contrato.id } })).contenido), pdf);
  assert.equal((await solicitar(base, path, 'GET', parte('ARRENDADOR'))).status, 404);
});
