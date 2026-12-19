import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { crearApp } from '../src/app.js';

const config = { claimsNamespace: 'https://rentify.app', internalSecret: 'rentify-test-internal-secret-32-bytes-minimum',
  identityNamespace: '2dcad73d-958b-4f73-b6ee-fd30184684f0', usuariosUrl: 'http://usuarios:8000', propiedadesUrl: 'http://propiedades:3002', arrendamientosUrl: 'http://arrendamientos:3003', finanzasUrl: 'http://finanzas:3004', timeoutMs: 100 };
const verificador = { verificar: async () => ({ sub: 'auth0|synthetic', 'https://rentify.app/roles': ['ARRENDADOR', 'ARRENDATARIO'] }) };

async function servidor(app) { const server = app.listen(0); await once(server, 'listening'); return server; }

test('sin capacidades solo permite onboarding autenticado y firma identidad derivada', async (t) => {
  let headers;
  const auth = { verificar: async () => ({ sub: 'auth0|new-user' }) };
  const server = await servidor(crearApp({verificador:auth,config,fetchImpl:async (_url,options)=>{headers=options.headers;return new Response('{}');}}));
  t.after(()=>server.close()); const base=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base+'/api/v1/usuarios/onboarding',{method:'POST'})).status,401);
  assert.equal((await fetch(base+'/api/v1/propiedades',{headers:{authorization:'Bearer ok'}})).status,403);
  assert.equal((await fetch(base+'/api/v1/usuarios/onboarding?x=1',{method:'POST',headers:{authorization:'Bearer ok'}})).status,403);
  assert.equal((await fetch(base+'/api/v1/usuarios/onboarding',{method:'POST',headers:{authorization:'Bearer ok','x-rentify-user-id':'attacker'}})).status,200);
  assert.equal(headers['x-rentify-capabilities'],'ONBOARDING');
  assert.notEqual(headers['x-rentify-user-id'],'attacker');
});

test('protege rutas y enruta Usuarios con contexto firmado, no al monolito', async (t) => {
  let llamada;
  const fetchImpl = async (url, options) => { llamada = { url, options }; return new Response(JSON.stringify({ exito: true }), { headers: { 'content-type': 'application/json' } }); };
  const server = await servidor(crearApp({ verificador, fetchImpl, config })); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/api/v1/usuarios/me`)).status, 401);
  const response = await fetch(`${base}/api/v1/usuarios/me`, { headers: { authorization: 'Bearer synthetic', 'x-rentify-user-id': 'attacker' } });
  assert.equal(response.status, 200); assert.equal(llamada.url, 'http://usuarios:8000/api/v1/usuarios/me');
  assert.match(llamada.options.headers['x-rentify-context-signature'], /^[0-9a-f]{64}$/);
  assert.notEqual(llamada.options.headers['x-rentify-user-id'], 'attacker');
});

test('enruta Propiedades y devuelve 503 controlado ante caída independiente', async (t) => {
  const server = await servidor(crearApp({ verificador, fetchImpl: async () => { throw new Error('offline'); }, config })); t.after(() => server.close());
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/propiedades`, { headers: { authorization: 'Bearer synthetic' } });
  assert.equal(response.status, 503); assert.equal((await response.json()).codigo, 'SERVICIO_NO_DISPONIBLE');
});

test('rechaza tokens inválidos y rutas fuera del mapa explícito', async (t) => {
  const invalido = { verificar: async () => { throw new Error('bad token'); } };
  const server = await servidor(crearApp({ verificador: invalido, fetchImpl: fetch, config })); t.after(() => server.close());
  assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/api/v1/usuarios/me`, { headers: { authorization: 'Bearer bad' } })).status, 401);
  const otro = await servidor(crearApp({ verificador, fetchImpl: fetch, config })); t.after(() => otro.close());
  assert.equal((await fetch(`http://127.0.0.1:${otro.address().port}/api/v1/monolito`, { headers: { authorization: 'Bearer ok' } })).status, 404);
});

test('separa rutas de Arrendamientos y Finanzas sin fallback', async (t) => {
  const urls=[]; const fetchImpl=async(url)=>{urls.push(url);return new Response('{}',{headers:{'content-type':'application/json'}});};
  const server=await servidor(crearApp({verificador,fetchImpl,config}));t.after(()=>server.close());const base=`http://127.0.0.1:${server.address().port}`;
  for(const path of ['/api/v1/contratos/00000000-0000-4000-8000-000000000001','/api/v1/invitaciones','/api/v1/contratos/00000000-0000-4000-8000-000000000001/cuotas','/api/v1/pagos/00000000-0000-4000-8000-000000000001/aprobar']) await fetch(base+path,{headers:{authorization:'Bearer ok'}});
  assert.deepEqual(urls.map(x=>new URL(x).host),['arrendamientos:3003','arrendamientos:3003','finanzas:3004','finanzas:3004']);
});

test('propaga correo verificado firmado únicamente a Usuarios', async (t) => {
  const cabeceras=[]; const fetchImpl=async(_url,options)=>{cabeceras.push(options.headers);return new Response('{}',{headers:{'content-type':'application/json'}});};
  const claims={ verificar:async()=>({sub:'auth0|email','https://rentify.app/roles':['ARRENDADOR'],'https://rentify.app/email':'tenant@example.test','https://rentify.app/email_verified':true}) };
  const server=await servidor(crearApp({verificador:claims,fetchImpl,config}));t.after(()=>server.close());const base=`http://127.0.0.1:${server.address().port}`;
  await fetch(`${base}/api/v1/usuarios/me`,{headers:{authorization:'Bearer ok'}});
  await fetch(`${base}/api/v1/propiedades`,{headers:{authorization:'Bearer ok'}});
  assert.equal(cabeceras[0]['x-rentify-verified-email'],'tenant@example.test');
  assert.equal(cabeceras[1]['x-rentify-verified-email'],undefined);
});

test('conserva bytes y cabeceras privadas del documento contractual', async t => {
  const pdf = Buffer.from('%PDF-1.7\ncontenido binario\n');
  const fetchImpl = async (url, options) => {
    assert.match(url, /^http:\/\/arrendamientos:3003\/api\/v1\/contratos\//);
    assert.equal(options.headers['x-rentify-service-signature'], undefined);
    return new Response(pdf, { headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="contrato.pdf"', 'cache-control': 'private, no-store' } });
  };
  const server = await servidor(crearApp({ verificador, fetchImpl, config }));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(base + '/api/v1/contratos/00000000-0000-4000-8000-000000000001/documento', { headers: { authorization: 'Bearer ok', 'x-rentify-service-signature': 'forged' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('content-disposition'), 'attachment; filename="contrato.pdf"');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf);
});

test('enruta firmas y PDF final con la identidad Auth0 firmada por Gateway', async t => {
  const pdf = Buffer.from('%PDF-1.7\nfinal\n');
  const ruta = '/api/v1/contratos/00000000-0000-4000-8000-000000000001/documento';
  const llamadas = [];
  const fetchImpl = async (url, options) => {
    assert.equal(new URL(url).host, 'arrendamientos:3003');
    assert.equal(options.headers['x-rentify-external-subject'], 'auth0|synthetic');
    assert.match(options.headers['x-rentify-context-signature'], /^[a-f0-9]{64}$/);
    llamadas.push(new URL(url).pathname);
    if (url.endsWith('/firmado')) return new Response(pdf, { headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="contrato-firmado.pdf"', 'cache-control': 'private, no-store' } });
    return Response.json({ exito: true }, { status: options.method === 'POST' ? 201 : 200 });
  };
  const server = await servidor(crearApp({ verificador, fetchImpl, config }));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + ruta + '/firma', { method: 'POST' })).status, 401);
  assert.equal((await fetch(base + ruta + '/firma', { method: 'POST', headers: { authorization: 'Bearer ok', 'x-rentify-external-subject': 'forged', 'content-type': 'application/json' }, body: '{}' })).status, 201);
  assert.equal((await fetch(base + ruta + '/firmas', { headers: { authorization: 'Bearer ok' } })).status, 200);
  const final = await fetch(base + ruta + '/firmado', { headers: { authorization: 'Bearer ok' } });
  assert.equal(final.status, 200);
  assert.equal(final.headers.get('content-disposition'), 'attachment; filename="contrato-firmado.pdf"');
  assert.equal(final.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(Buffer.from(await final.arrayBuffer()), pdf);
  assert.deepEqual(llamadas, [ruta + '/firma', ruta + '/firmas', ruta + '/firmado']);
});
