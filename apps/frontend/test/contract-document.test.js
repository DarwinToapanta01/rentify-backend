import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { generarContratoPdf } from '../../arrendamientos/src/infraestructura/pdf/generarContratoPdf.js';
import { reenviarGateway } from '../lib/gateway-proxy.js';
import { documentoSinEmitir, emitirDocumento, mensajeDocumento, obtenerDocumento, permisosDocumento } from '../lib/contract-document.js';
import { ErrorApi } from '../lib/api-client.js';

const id = '00000000-0000-4000-8000-000000000001';
const path = ['contratos', id, 'documento'];
const url = `http://frontend/api/gateway/${path.join('/')}`;
const contexto = { params: Promise.resolve({ path }) };
const auth0 = { getSession: async () => ({ user: { sub: 'synthetic' } }), getAccessToken: async () => ({ token: 'server-only-test-token' }) };
const opciones = { auth0, gateway: 'http://gateway' };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pdf = await generarContratoPdf({
  arrendador: { nombre: 'Ana', apellido: 'Prueba', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-A' },
  arrendatario: { nombre: 'Luis', apellido: 'Prueba', tipoDocumento: 'PASAPORTE', numeroIdentificacion: 'TEST-B' },
  propiedad: { direccion: 'Calle ficticia', descripcion: 'Casa de prueba' }, unidad: { codigo: 'A-1', tipo: 'CASA_COMPLETA' },
  contrato: { id, inicio: '2027-01-01', fin: '2027-12-31', canonMensual: '250', montoGarantia: '100', diaVencimiento: 5 }
});

test('el PDF real pasa por BFF y cliente binario con el mismo SHA-256', async t => {
  const anterior = global.fetch;
  t.after(() => { global.fetch = anterior; });
  global.fetch = async (ruta, options) => {
    assert.equal(ruta, `/api/gateway/${path.join('/')}`);
    const response = await reenviarGateway(new Request(url, options), contexto, {
      ...opciones, fetchImpl: async (destino, request) => {
        assert.equal(destino, `http://gateway/api/v1/${path.join('/')}`);
        assert.equal(request.headers.authorization, 'Bearer server-only-test-token');
        assert.equal(request.headers.accept, 'application/pdf, application/json');
        return new Response(pdf, { headers: { 'content-type': 'application/pdf' } });
      }
    });
    assert.equal(response.headers.get('content-disposition'), 'attachment; filename="contrato.pdf"');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('authorization'), null);
    return response;
  };
  const recibido = Buffer.from(await (await obtenerDocumento(id)).arrayBuffer());
  assert.deepEqual(recibido, pdf);
  assert.equal(sha256(recibido), sha256(pdf));
});

test('BFF requiere sesión y conserva estados documentales sin transformar errores en PDF', async t => {
  const sinSesion = await reenviarGateway(new Request(url), contexto, { ...opciones, auth0: { getSession: async () => null }, fetchImpl: () => assert.fail('No debe llamar al Gateway') });
  assert.equal(sinSesion.status, 401);
  const anterior = global.fetch;
  t.after(() => { global.fetch = anterior; });
  for (const [status, codigo] of [[401, 'NO_AUTENTICADO'], [403, 'ACCESO_DENEGADO'], [404, 'DOCUMENTO_NO_ENCONTRADO'], [404, 'CONTRATO_NO_ENCONTRADO'], [503, 'SERVICIO_NO_DISPONIBLE']]) {
    global.fetch = async (_, options) => reenviarGateway(new Request(url, options), contexto, { ...opciones, fetchImpl: async () => Response.json({ codigo }, { status }) });
    await assert.rejects(obtenerDocumento(id), error => {
      assert.equal(error.status, status);
      assert.equal(error.codigo, codigo);
      assert.equal(documentoSinEmitir(error), codigo === 'DOCUMENTO_NO_ENCONTRADO');
      assert.ok(mensajeDocumento(error).length > 10);
      return true;
    });
  }
  const respuesta = await reenviarGateway(new Request(url), contexto, { ...opciones, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(respuesta.status, 503);
  assert.equal(respuesta.headers.get('content-disposition'), null);
});

test('el POST conserva autorización y metadatos y muestra datos incompletos', async t => {
  const anterior = global.fetch;
  t.after(() => { global.fetch = anterior; });
  global.fetch = async (_, options) => reenviarGateway(new Request(url, options), contexto, { ...opciones, fetchImpl: async (_, request) => {
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.authorization, 'Bearer server-only-test-token');
    return Response.json({ exito: true, datos: { sha256: sha256(pdf) } }, { status: 201 });
  } });
  assert.deepEqual(await emitirDocumento(id), { sha256: sha256(pdf) });
  global.fetch = async () => Response.json({ codigo: 'DATOS_CONTRACTUALES_INCOMPLETOS' }, { status: 422 });
  await assert.rejects(emitirDocumento(id), e => /perfil contractual/.test(mensajeDocumento(e)));
});

test('permisos documentales distinguen dueño, arrendatario y terceros', () => {
  const contrato = { arrendadorId: 'arr', inquilinoId: 'inq' };
  assert.deepEqual(permisosDocumento(contrato, { id: 'arr', capacidades: ['ARRENDADOR'] }), { consultar: true, generar: true });
  assert.deepEqual(permisosDocumento(contrato, { id: 'inq', capacidades: ['ARRENDATARIO'] }), { consultar: true, generar: false });
  assert.deepEqual(permisosDocumento(contrato, { id: 'inq', capacidades: ['ARRENDADOR', 'ARRENDATARIO'] }), { consultar: true, generar: false });
  assert.deepEqual(permisosDocumento(contrato, { id: 'tercero', capacidades: ['ARRENDADOR'] }), { consultar: false, generar: false });
  assert.equal(permisosDocumento(contrato, { id: 'arr', capacidades: ['ARRENDATARIO'] }).generar, false);
});

test('rechaza respuestas exitosas que no contienen un PDF', async t => {
  const anterior = global.fetch;
  t.after(() => { global.fetch = anterior; });
  global.fetch = async () => Response.json({ exito: true });
  await assert.rejects(obtenerDocumento(id), { codigo: 'PDF_INVALIDO' });
  global.fetch = async () => new Response('archivo incorrecto', { headers: { 'content-type': 'application/pdf' } });
  await assert.rejects(obtenerDocumento(id), { codigo: 'PDF_INVALIDO' });
  assert.match(mensajeDocumento(new ErrorApi(503, {})), /no está disponible/);
});

test('firma y PDF final pasan exclusivamente por BFF, validando su hash', async t => {
  const { consultarFirmas, registrarFirma, comprobarHashDocumento, mensajeFirma } = await import('../lib/contract-document.js');
  const original = new Blob([pdf], { type: 'application/pdf' });
  await comprobarHashDocumento(original, sha256(pdf));
  await assert.rejects(comprobarHashDocumento(original, '0'.repeat(64)), {codigo:'VERSION_DOCUMENTO_INCORRECTA'});
  const anterior=global.fetch; t.after(()=>{global.fetch=anterior;});
  global.fetch=async (ruta,options)=>{
    const partes=ruta.split('/').slice(3);
    return reenviarGateway(new Request('http://frontend'+ruta,options),{params:Promise.resolve({path:partes})},{...opciones,fetchImpl:async(destino,request)=>{
      assert.equal(request.headers.authorization,'Bearer server-only-test-token');
      if(destino.endsWith('/firmado'))return new Response(pdf,{headers:{'content-type':'application/pdf'}});
      if(destino.endsWith('/firma')) {const datos=JSON.parse(Buffer.from(request.body).toString());assert.equal(datos.documentoSha256,sha256(pdf));assert.equal(datos.consentimientoAceptado,true);return Response.json({datos:{estado:'FIRMA_PARCIAL'}},{status:201});}
      return Response.json({datos:{estado:'PENDIENTE_FIRMAS'}});
    }});
  };
  assert.equal((await consultarFirmas(id)).estado,'PENDIENTE_FIRMAS');
  assert.equal((await registrarFirma(id,{documentoSha256:sha256(pdf),consentimientoAceptado:true})).estado,'FIRMA_PARCIAL');
  assert.equal(sha256(Buffer.from(await (await obtenerDocumento(id,undefined,true)).arrayBuffer())),sha256(pdf));
  const respuesta=await global.fetch(`/api/gateway/contratos/${id}/documento/firmado`,{method:'GET'});
  assert.equal(respuesta.headers.get('content-disposition'),'attachment; filename="contrato-firmado.pdf"');
  assert.equal(respuesta.headers.get('cache-control'),'private, no-store');
  assert.match(mensajeFirma(new ErrorApi(409,{codigo:'FIRMA_DUPLICADA',mensaje:'Ya firmó.'})),/Ya firmó/);
});
