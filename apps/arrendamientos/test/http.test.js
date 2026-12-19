import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { crearApp } from '../src/presentacion/app.js';
const secret = 'rentify-test-internal-secret-32-bytes-minimum', id = '00000000-0000-4000-8000-000000000001';
test('protege Arrendamientos y expone healthcheck', async (t) => {
  const server = crearApp({ gestion: { listarContratos: async () => [] }, secret }).listen(0); await once(server, 'listening'); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`, path = '/api/v1/contratos';
  assert.equal((await fetch(base + '/health')).status, 200); assert.equal((await fetch(base + path)).status, 401);
  const headers = crearCabecerasContexto({ secret, method: 'GET', path, userId: id, capabilities: ['ARRENDADOR'] });
  assert.equal((await fetch(base + path, { headers })).status, 200);
});

test('registra una invitación con UUID internos seleccionados por la interfaz', async (t) => {
  const path='/api/v1/invitaciones', unidadId='00000000-0000-4000-8000-000000000010', inquilinoId='00000000-0000-4000-8000-000000000020'; let recibidos;
  const gestion={crearInvitacion:async(datos,usuario)=>{recibidos={datos,usuario};return{id:'00000000-0000-4000-8000-000000000030',...datos,estado:'PENDIENTE'};}};
  const server=crearApp({gestion,secret}).listen(0);await once(server,'listening');t.after(()=>server.close());
  const signed=crearCabecerasContexto({secret,method:'POST',path,userId:id,capabilities:['ARRENDADOR']});
  const response=await fetch(`http://127.0.0.1:${server.address().port}${path}`,{method:'POST',headers:{...signed,'content-type':'application/json'},body:JSON.stringify({unidadId,inquilinoId})});
  assert.equal(response.status,201);assert.deepEqual(recibidos.datos,{unidadId,inquilinoId});assert.ok(recibidos.usuario.capacidades.includes('ARRENDADOR'));
});

test('documento comprueba participación antes de generar o descargar', async (t) => {
  const tercero='00000000-0000-4000-8000-000000000002';
  const path=`/api/v1/contratos/${id}/documento`;
  let llamadas=0;
  const gestion={obtenerContrato:async(_id,usuario)=>{if(usuario.id!==id){const e=new Error('Contrato no encontrado');e.status=404;e.codigo='CONTRATO_NO_ENCONTRADO';throw e;}return {id};}};
  const documentos={generar:async()=>{llamadas++;return {version:1};},descargar:async()=>{llamadas++;return Buffer.from('%PDF-test');}};
  const server=crearApp({gestion,secret,documentos}).listen(0);await once(server,'listening');t.after(()=>server.close());
  const base=`http://127.0.0.1:${server.address().port}`;
  const signed=(method,userId)=>crearCabecerasContexto({secret,method,path,userId,capabilities:['ARRENDADOR']});
  assert.equal((await fetch(base+path,{method:'POST'})).status,401);
  assert.equal((await fetch(base+path,{method:'POST',headers:signed('POST',tercero)})).status,404);
  assert.equal(llamadas,0);
  assert.equal((await fetch(base+path,{method:'POST',headers:signed('POST',id)})).status,201);
  const respuesta=await fetch(base+path,{headers:signed('GET',id)});
  assert.equal(respuesta.status,200);assert.match(respuesta.headers.get('content-type'),/^application\/pdf/);
  assert.equal(await respuesta.text(),'%PDF-test');
});
