import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { reenviarGateway } from '../lib/gateway-proxy.js';

// Run against a disposable Arrendamientos instance and synthetic PostgreSQL fixtures.
const root = fileURLToPath(new URL('../../../', import.meta.url));
const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = process.env.TEST_SIGNATURES_URL ?? 'http://127.0.0.1:3018';
const secret = process.env.TEST_SIGNATURES_SECRET ?? 'rentify-signatures-browser-synthetic-context-only';
assert.equal(new URL(backend).hostname, '127.0.0.1');
assert.notEqual(new URL(backend).port, '3000');
const sync = process.argv.includes('--sync');
const fixtures = JSON.parse((await readFile(resolve(process.env.TEST_SIGNATURES_FIXTURES ?? join(root, 'tmp/frontend-contract-browser', sync ? 'sync-fixtures.json' : 'signature-fixtures.json')), 'utf8')).replace(/^\uFEFF/, ''));
assert.equal(fixtures.length, 2);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const tmp = join(root, 'tmp');
await mkdir(tmp, { recursive: true });
const cwd = await mkdtemp(join(tmp, 'firmas-browser-'));
await mkdir(join(cwd, 'app'));
for (const nombre of ['components', 'lib']) await cp(join(frontend, nombre), join(cwd, nombre), { recursive: true });
for (const nombre of ['jsconfig.json','postcss.config.mjs']) await cp(join(frontend,nombre),join(cwd,nombre));
for (const nombre of ['layout.jsx','globals.css']) await cp(join(frontend,'app',nombre),join(cwd,'app',nombre));
await writeFile(join(cwd, 'app/page.jsx'), `import Dashboard from '@/components/Dashboard.jsx';\nexport default function Page(){return <Dashboard user={{name:'Persona de prueba',email:'synthetic@example.test'}}/>;}\n`);
const next = join(root, 'node_modules/next/dist/bin/next');
const web = 'http://127.0.0.1:3019';
const server = spawn(process.execPath, [next,'dev','--hostname','127.0.0.1','--port','3019'], { cwd, stdio: ['ignore','pipe','pipe'], windowsHide: true });
server.stdout.on('data', x => process.stdout.write(x));
server.stderr.on('data', x => process.stderr.write(x));
let browser;

function enviarBackend(path, method, usuario, body, signal) {
  const headers = crearCabecerasContexto({ secret, method, path, userId: usuario.id, capabilities: usuario.capacidades, externalSubject: usuario.identidadExterna, nonce: randomUUID() });
  return fetch(backend + path, { method, headers: { ...headers, 'content-type':'application/json' }, body: ['GET','HEAD'].includes(method) ? undefined : body, signal });
}

async function abrir(usuario, movil = false) {
  const context = await browser.newContext({ viewport: movil ? {width:390,height:844} : {width:1440,height:900}, isMobile:movil, hasTouch:movil, deviceScaleFactor:movil?2:1, acceptDownloads:true });
  const page = await context.newPage();
  const contador = { firmas:0, consultas:0, errores:0, navegaciones:0 };
  page.on('pageerror', () => contador.errores++);
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) contador.navegaciones++;
  });
  await page.route('**/api/gateway/**', async route => {
    const entrada = route.request(), url = new URL(entrada.url());
    if (url.pathname.endsWith('/documento/firmas')) contador.consultas++;
    const path = url.pathname.split('/api/gateway/')[1].split('/');
    const respuesta = await reenviarGateway(new Request(entrada.url(), { method:entrada.method(), headers:entrada.headers(), body: ['GET','HEAD'].includes(entrada.method()) ? undefined : entrada.postDataBuffer() }), {params:Promise.resolve({path})}, {
      auth0:{ getSession:async()=>({user:{sub:usuario.identidadExterna}}), getAccessToken:async()=>({token:'synthetic-browser-token'}) },
      gateway:'http://gateway-test',
      fetchImpl:async(destino, opciones)=>{
        assert.equal(opciones.headers.authorization,'Bearer synthetic-browser-token');
        const ruta = new URL(destino).pathname;
        if(ruta==='/api/v1/usuarios/me')return Response.json({id:usuario.id,capacidades:usuario.capacidades,nombre:'Persona',apellido:'Prueba'});
        if(ruta==='/api/v1/propiedades'||ruta.endsWith('/cuotas')||ruta.endsWith('/pagos'))return Response.json({datos:[]});
        if(ruta.endsWith('/garantia'))return Response.json({codigo:'GARANTIA_NO_ENCONTRADA'},{status:404});
        if(ruta.endsWith('/documento/firma')&&opciones.method==='POST')contador.firmas++;
        return enviarBackend(ruta+new URL(destino).search,opciones.method,usuario,opciones.body,opciones.signal);
      }
    });
    await route.fulfill({status:respuesta.status,headers:Object.fromEntries(respuesta.headers),body:Buffer.from(await respuesta.arrayBuffer())});
  });
  page.on('dialog',async dialog=>{ await dialog.dismiss(); assert.fail('Se abrió un diálogo nativo'); });
  await page.goto(web);
  if(movil)await page.getByRole('button',{name:'Abrir menú'}).click();
  await page.getByRole('button',{name:usuario.capacidades.includes('ARRENDADOR')?'Arrendamientos':'Mis arrendamientos',exact:true}).click();
  return {context,page,contador};
}

async function revisar(page, original) {
  await page.getByRole('button',{name:'Ver seguimiento',exact:true}).click();
  await page.getByRole('button',{name:'Revisar y firmar contrato'}).click();
  const iframe=page.locator('iframe[title="Vista previa del contrato PDF"]');
  await iframe.waitFor();
  const bytes=Buffer.from(await page.evaluate(async url=>Array.from(new Uint8Array(await (await fetch(url)).arrayBuffer())),await iframe.getAttribute('src')));
  assert.equal(sha256(bytes),original.sha256);
  await page.getByRole('checkbox').check();
  return page.getByRole('button',{name:'Confirmar firma'});
}

async function dibujar(page, movil) {
  const canvas=page.getByLabel('Área para dibujar firma');
  await canvas.scrollIntoViewIfNeeded();
  const rect=await canvas.boundingBox();
  assert.ok(rect && rect.width>100);
  const puntos=[{x:rect.x+20,y:rect.y+40},{x:rect.x+50,y:rect.y+80},{x:rect.x+90,y:rect.y+35},{x:rect.x+125,y:rect.y+70},{x:rect.x+155,y:rect.y+45}];
  if(movil){
    const pixelRatio=await canvas.evaluate(el=>el.width/el.clientWidth);
    assert.ok(pixelRatio>=1.9);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[puntos[0]]});
    for(const punto of puntos.slice(1))await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[punto]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  }else{
    await page.mouse.move(puntos[0].x,puntos[0].y);
    await page.mouse.down();
    for(const punto of puntos.slice(1))await page.mouse.move(punto.x,punto.y,{steps:5});
    await page.mouse.up();
  }
}

async function estado(caso,usuario){
  const r=await enviarBackend(`/api/v1/contratos/${caso.contratoId}/documento/firmas`,'GET',usuario);
  assert.equal(r.status,200);
  return (await r.json()).datos;
}

try {
  assert.equal((await fetch(backend+'/health')).status,200);
  for(let intento=0;intento<60;intento++){try{if((await fetch(web)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  if (sync) {
    const { probarSincronizacion } = await import('./sincronizacion.browser.mjs');
    await probarSincronizacion({ caso: fixtures[0], entrega: fixtures[1], abrir, dibujar, estado, sha256 });
  } else {
  const caso=fixtures[0];
  const tenant=await abrir(caso.inq,true);
  const confirmar=await revisar(tenant.page,caso.original);
  assert.equal(await confirmar.isEnabled(),false);
  await dibujar(tenant.page,true);
  await confirmar.waitFor();
  assert.equal(await confirmar.isEnabled(),true);
  await tenant.page.getByRole('button',{name:'Limpiar',exact:true}).click();
  assert.equal(await confirmar.isEnabled(),false);
  await dibujar(tenant.page,true);
  const anchos=await tenant.page.evaluate(()=>({viewport:document.documentElement.clientWidth,body:document.documentElement.scrollWidth,modal:document.querySelector('[role=dialog]').clientWidth,contenido:document.querySelector('[role=dialog]').scrollWidth}));
  assert.ok(anchos.body<=anchos.viewport+1&&anchos.contenido<=anchos.modal+1,JSON.stringify(anchos));
  await tenant.page.screenshot({path:join(cwd,'firma-movil.png')});
  await confirmar.click();
  await tenant.page.getByRole('alertdialog').getByRole('button',{name:'Registrar consentimiento'}).click();
  await tenant.page.getByText('Una parte ha firmado',{exact:true}).waitFor();
  assert.equal(tenant.contador.firmas,1);
  assert.equal((await estado(caso,caso.inq)).firmas.find(f=>f.rol==='ARRENDATARIO').modalidad,'DIBUJADA');
  await tenant.page.getByRole('button',{name:'Cerrar',exact:true}).click();
  await tenant.page.getByRole('button',{name:'Abrir menú'}).click();
  await tenant.page.getByRole('button',{name:'Inicio',exact:true}).click();
  await tenant.page.getByText('Bienvenido a Rentify',{exact:true}).waitFor();
  await tenant.context.close();
  console.log('OK arrendatario: firma táctil real, DPR, limpieza, 390 px y navegación');

  const owner=await abrir(caso.arr);
  const confirmarOwner=await revisar(owner.page,caso.original);
  await dibujar(owner.page,false);
  assert.equal(await confirmarOwner.isEnabled(),true);
  await owner.page.screenshot({path:join(cwd,'firma-escritorio.png')});
  await confirmarOwner.click();
  await owner.page.getByRole('alertdialog').getByRole('button',{name:'Registrar consentimiento'}).click();
  await owner.page.getByText('Ambas partes firmaron',{exact:true}).waitFor();
  const completo=await estado(caso,caso.arr);
  assert.equal(completo.estado,'FIRMADO');
  const [download]=await Promise.all([owner.page.waitForEvent('download'),owner.page.getByRole('button',{name:'Descargar PDF firmado'}).click()]);
  assert.equal(download.suggestedFilename(),'contrato-firmado.pdf');
  assert.equal(sha256(await readFile(await download.path())),completo.firmado.sha256);
  assert.equal(owner.contador.firmas,1);
  const [original]=await Promise.all([owner.page.waitForEvent('download'),owner.page.getByRole('button',{name:'Descargar PDF original'}).click()]);
  assert.equal(sha256(await readFile(await original.path())),caso.original.sha256);
  await owner.context.close();
  const nuevamente=await abrir(caso.inq,true);
  await nuevamente.page.getByRole('button',{name:'Ver seguimiento',exact:true}).click();
  await nuevamente.page.getByText('Ambas partes firmaron',{exact:true}).waitFor();
  const [descargaTenant]=await Promise.all([nuevamente.page.waitForEvent('download'),nuevamente.page.getByRole('button',{name:'Descargar PDF firmado'}).click()]);
  assert.equal(sha256(await readFile(await descargaTenant.path())),completo.firmado.sha256);
  assert.equal(await nuevamente.page.getByRole('button',{name:'Revisar y firmar contrato'}).count(),0);
  await nuevamente.context.close();
  console.log('OK arrendador: ratón, confirmación, PDF final PostgreSQL y descarga idéntica para ambas partes');

  const accesible=await abrir(fixtures[1].inq);
  const aceptar=await revisar(accesible.page,fixtures[1].original);
  await accesible.page.getByRole('radio',{name:'Consentimiento textual accesible'}).check();
  assert.equal(await accesible.page.getByLabel('Área para dibujar firma').count(),0);
  await accesible.page.getByRole('textbox',{name:'Escriba ACEPTO para confirmar'}).pressSequentially('ACEPTO');
  assert.equal(await aceptar.isEnabled(),true);
  await aceptar.click();
  await accesible.page.getByRole('alertdialog').getByRole('button',{name:'Registrar consentimiento'}).click();
  await accesible.page.getByText('Una parte ha firmado',{exact:true}).waitFor();
  assert.equal((await estado(fixtures[1],fixtures[1].inq)).firmas.find(f=>f.rol==='ARRENDATARIO').modalidad,'CONSENTIMIENTO_ACCESIBLE');
  await accesible.context.close();
  console.log('OK consentimiento accesible sin imagen manuscrita');
  const tercero=await abrir({id:randomUUID(),capacidades:['ARRENDADOR'],identidadExterna:'auth0|browser-third'});
  await tercero.page.getByText('No hay contratos registrados.').waitFor();
  assert.equal(await tercero.page.getByRole('button',{name:'Revisar y firmar contrato'}).count(),0);
  await tercero.context.close();
  console.log('OK tercero sin acceso');
  console.log('Capturas de prueba: '+cwd);
  }
} finally { await browser?.close();server.kill(); }
