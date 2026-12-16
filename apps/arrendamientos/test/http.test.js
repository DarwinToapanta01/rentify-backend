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
