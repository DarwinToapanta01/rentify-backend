import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { generarContratoPdf } from '../../arrendamientos/src/infraestructura/pdf/generarContratoPdf.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const frontend = fileURLToPath(new URL('../', import.meta.url));
const tmp = join(root, 'tmp');
await mkdir(tmp, {recursive:true});
const cwd = await mkdtemp(join(tmp, 'confirmaciones-browser-'));
await mkdir(join(cwd,'app'));
for(const n of ['components','lib'])await cp(join(frontend,n),join(cwd,n),{recursive:true});
for(const n of ['jsconfig.json','postcss.config.mjs'])await cp(join(frontend,n),join(cwd,n));
for(const n of ['layout.jsx','globals.css'])await cp(join(frontend,'app',n),join(cwd,'app',n));
await writeFile(join(cwd,'app/page.jsx'),`import Dashboard from '@/components/Dashboard.jsx';\nexport default function Page(){return <Dashboard user={{name:'Persona de prueba'}}/>;}\n`);
const web='http://127.0.0.1:3021';
const server=spawn(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3021'],{cwd,stdio:['ignore','pipe','pipe'],windowsHide:true});
server.stdout.on('data',x=>process.stdout.write(x));server.stderr.on('data',x=>process.stderr.write(x));
const contrato={id:'contrato-test',invitacionId:'inv-test',arrendadorId:'arr',inquilinoId:'inq',inicio:'2027-01-01',fin:'2027-12-31',canonMensual:'250.00',montoGarantia:'100.00',diaVencimiento:5,estado:'ACTIVO',versionTerminos:'v1',ocupacion:{estado:'ENTREGA_PENDIENTE'}};
const pdf=await generarContratoPdf({contrato,arrendador:{nombre:'Ana',apellido:'Prueba',tipoDocumento:'PASAPORTE',numeroIdentificacion:'TEST-A'},arrendatario:{nombre:'Luis',apellido:'Prueba',tipoDocumento:'PASAPORTE',numeroIdentificacion:'TEST-B'},propiedad:{direccion:'Calle ficticia',descripcion:'Casa'},unidad:{codigo:'A-1',tipo:'CASA_COMPLETA'}});
const hash=createHash('sha256').update(pdf).digest('hex');
let browser;
async function abrir({rol='ARRENDADOR',movil=false,emitido=false,ocupacion='ENTREGA_PENDIENTE'}={}){
  const context=await browser.newContext({viewport:movil?{width:390,height:844}:{width:1440,height:900},isMobile:movil,hasTouch:movil});
  const page=await context.newPage();
  const state={posts:[],nativas:0,emitido,firmado:false,ocupacion,finalizado:false,fallarPago:false};
  const c=()=>({...contrato,ocupacion:{estado:state.ocupacion},estado:state.finalizado?'FINALIZADO':'ACTIVO'});
  const profile={id:rol==='ARRENDADOR'?'arr':'inq',capacidades:[rol],nombre:'Persona',apellido:'Prueba'};
  const estadoFirmas=()=>({documentoVersion:1,documentoSha256:hash,consentimiento:{version:'v1',texto:'He revisado el PDF y acepto sus condiciones.'},rolActual:rol,puedeFirmar:!state.firmado,estado:state.firmado?'FIRMA_PARCIAL':'PENDIENTE_FIRMAS',firmas:[{rol:'ARRENDADOR',estado:state.firmado?'REGISTRADA':'PENDIENTE'},{rol:'ARRENDATARIO',estado:'PENDIENTE'}]});
  page.on('dialog',async d=>{state.nativas++; await d.dismiss();});
  await page.route('**/api/gateway/**',async route=>{
    const path=new URL(route.request().url()).pathname.split('/api/gateway/')[1];
    const method=route.request().method(); const json=(datos,status=200)=>route.fulfill({status,json:datos});
    if(method==='POST'){
      state.posts.push({path,body:route.request().postDataJSON()});
      await new Promise(r=>setTimeout(r,650));
      if(path.endsWith('/entrega/confirmar'))state.ocupacion='ENTREGADA';
      if(path.endsWith('/finalizar'))state.finalizado=true;
      if(path==='pagos/pago-test/rechazar'&&state.fallarPago)return json({codigo:state.fallarPago===403?'ACCESO_DENEGADO':'DATOS_INVALIDOS',mensaje:state.fallarPago===403?'No autorizado para rechazar.':'Error de prueba.'},state.fallarPago);
      if(path.endsWith('/documento/firma')){state.firmado=true;return json({datos:estadoFirmas()},201);}
      if(path.endsWith('/documento')){state.emitido=true;return json({datos:{sha256:hash,version:1}},201);}
      return json({datos:{}},200);
    }
    if(path==='usuarios/me')return json(profile);
    if(path==='contratos')return json([c()]);
    if(path==='invitaciones')return json([{id:'inv-test',arrendadorId:'arr',inquilinoId:'inq',estado:'PENDIENTE'}]);
    if(path===`contratos/${contrato.id}`)return json(c());
    if(path.endsWith('/documento/firmas'))return state.emitido?json({datos:estadoFirmas()}):json({codigo:'DOCUMENTO_NO_ENCONTRADO'},404);
    if(path.endsWith('/documento')&&state.emitido)return route.fulfill({status:200,body:pdf,headers:{'content-type':'application/pdf'}});
    if(path.endsWith('/garantia'))return state.garantia?json({datos:state.garantia}):json({codigo:'GARANTIA_NO_ENCONTRADA'},404);
    if(path.endsWith('/pagos'))return json([{id:'pago-test',importe:'250.00',medio:'EFECTIVO',estado:state.pago??'PENDIENTE_APROBACION'}]);
    return json([]);
  });
  await page.goto(web);
  async function nav(nombre){if(movil)await page.getByRole('button',{name:'Abrir menú'}).click();await page.getByRole('button',{name:nombre,exact:true}).click();}
  return {page,context,state,nav};
}
const modal=page=>page.getByRole('alertdialog');
async function cancelar(page,trigger,state){
  const antes=state.posts.length;await trigger.click();await modal(page).waitFor();
  await modal(page).getByRole('button',{name:'Cancelar',exact:true}).click();await modal(page).waitFor({state:'detached'});
  assert.equal(state.posts.length,antes);assert.ok(await trigger.evaluate(el=>document.activeElement===el));
}
async function aceptar(page,etiqueta){await modal(page).getByRole('button',{name:etiqueta,exact:true}).click();await modal(page).waitFor({state:'detached'});}
try{
  for(let i=0;i<60;i++){try{if((await fetch(web)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const owner=await abrir();const {page,state}=owner;await owner.nav('Arrendamientos');
  await cancelar(page,page.getByRole('button',{name:'Cancelar',exact:true}),state);
  await page.getByRole('button',{name:'Cancelar',exact:true}).click();await aceptar(page,'Cancelar invitación');assert.equal(state.posts.filter(p=>p.path==='invitaciones/inv-test/cancelar').length,1);
  await page.getByRole('button',{name:'Ver seguimiento'}).click();
  const seguimiento=page.getByRole('dialog',{name:'Seguimiento del contrato'});
  const entrega=seguimiento.getByRole('button',{name:'Confirmar entrega',exact:true});await entrega.click();
  await modal(page).waitFor();const cancelarBtn=modal(page).getByRole('button',{name:'Cancelar',exact:true}), confirmarBtn=modal(page).getByRole('button',{name:'Confirmar entrega',exact:true});
  assert.ok(await cancelarBtn.evaluate(el=>document.activeElement===el));
  await page.keyboard.press('Shift+Tab');assert.ok(await confirmarBtn.evaluate(el=>document.activeElement===el));
  await page.keyboard.press('Tab');assert.ok(await cancelarBtn.evaluate(el=>document.activeElement===el));
  await page.keyboard.press('Escape');await modal(page).waitFor({state:'detached'});assert.equal(state.posts.length,1);assert.ok(await entrega.evaluate(el=>document.activeElement===el));
  await entrega.click();await page.keyboard.press('Tab');await page.keyboard.press('Enter');
  await modal(page).getByText('Procesando solicitud…').waitFor();assert.equal(await confirmarBtn.isEnabled(),false);assert.equal(await cancelarBtn.isEnabled(),false);
  await confirmarBtn.evaluate(el=>el.click());await page.keyboard.press('Escape');assert.ok(await modal(page).isVisible());
  await modal(page).waitFor({state:'detached'});assert.equal(state.posts.filter(p=>p.path.endsWith('/entrega/confirmar')).length,1);
  await page.getByText('Entrega confirmada.',{exact:true}).waitFor();
  const finalizar=seguimiento.getByRole('button',{name:'Finalizar contrato',exact:true});await cancelar(page,finalizar,state);
  await finalizar.click();assert.ok(await modal(page).getByRole('button',{name:'Finalizar contrato'}).evaluate(el=>el.classList.contains('btn-confirm-danger')));
  await modal(page).getByRole('button',{name:'Finalizar contrato'}).dblclick({force:true});await modal(page).waitFor({state:'detached'});assert.equal(state.posts.filter(p=>p.path.endsWith('/finalizar')).length,1);
  await seguimiento.getByRole('button',{name:'Cerrar',exact:true}).click();
  await owner.nav('Finanzas');const rechazar=page.getByRole('button',{name:'Rechazar',exact:true});await cancelar(page,rechazar,state);
  state.fallarPago=403;await rechazar.click();await aceptar(page,'Rechazar pago');await page.locator('.toast-error').getByText('No autorizado para rechazar.',{exact:true}).waitFor();assert.equal(await page.getByText('Pago rechazado.',{exact:true}).count(),0);
  assert.deepEqual(state.posts.find(p=>p.path==='pagos/pago-test/rechazar').body,{observacion:'Rechazado desde el panel'});
  state.fallarPago=422;await rechazar.click();await aceptar(page,'Rechazar pago');await page.locator('.toast-error').getByText('Error de prueba.',{exact:true}).waitFor();
  state.fallarPago=503;await rechazar.click();await aceptar(page,'Rechazar pago');await page.locator('.toast-error').getByText(/no disponible/i).waitFor();assert.equal(await page.getByText('Pago rechazado.',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Generar cuota',exact:true}).click();
  const periodo=page.locator('input[name="periodo"]');
  await periodo.fill('2027-06');
  state.garantia={importe:'100.00',medio:'EFECTIVO',confirmadoEn:'2027-01-01'};
  state.pago='APROBADO';
  await owner.context.setOffline(true);
  await page.waitForFunction(()=>!navigator.onLine);
  await owner.context.setOffline(false);
  await page.getByText('CONFIRMADA',{exact:true}).waitFor({timeout:10000});
  await page.getByText('APROBADO',{exact:true}).waitFor({timeout:10000});
  assert.equal(await periodo.inputValue(),'2027-06');
  console.log('OK garantía y pago sincronizados al reconectar, formulario conservado');
  assert.equal(state.nativas,0);await owner.context.close();
  console.log('OK entrega, finalización, invitación, pago, Escape, foco, Tab, bloqueo de doble clic y fallo 403');

  const tenant=await abrir({rol:'ARRENDATARIO',movil:true});await tenant.nav('Mis arrendamientos');
  const invitacion=tenant.page.getByRole('button',{name:'Rechazar',exact:true});await invitacion.click();await modal(tenant.page).waitFor();
  const ancho=await modal(tenant.page).evaluate(el=>({width:el.getBoundingClientRect().width,viewport:innerWidth,scroll:el.scrollWidth,client:el.clientWidth}));assert.ok(ancho.width<ancho.viewport&&ancho.scroll<=ancho.client+1);
  await tenant.page.screenshot({path:join(cwd,'confirmacion-movil.png')});
  await modal(tenant.page).getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(tenant.state.posts.length,0);
  await invitacion.click();await aceptar(tenant.page,'Rechazar invitación');assert.equal(tenant.state.posts.length,1);assert.equal(tenant.state.nativas,0);await tenant.context.close();
  console.log('OK invitación en viewport móvil de 390 px');

  const docs=await abrir();await docs.nav('Arrendamientos');await docs.page.getByRole('button',{name:'Ver seguimiento'}).click();
  const generar=docs.page.getByRole('button',{name:'Generar contrato PDF'});await cancelar(docs.page,generar,docs.state);
  await generar.click();await aceptar(docs.page,'Emitir PDF');assert.equal(docs.state.posts.filter(p=>p.path.endsWith('/documento')).length,1);
  await docs.page.getByRole('button',{name:'Revisar y firmar contrato'}).click();await docs.page.getByRole('checkbox').check();await docs.page.getByRole('radio',{name:'Consentimiento textual accesible'}).check();await docs.page.getByRole('textbox',{name:'Escriba ACEPTO para confirmar'}).fill('ACEPTO');
  const firma=docs.page.getByRole('button',{name:'Confirmar firma',exact:true});await cancelar(docs.page,firma,docs.state);
  await firma.click();await aceptar(docs.page,'Registrar consentimiento');const body=docs.state.posts.find(p=>p.path.endsWith('/documento/firma')).body;assert.equal(body.documentoSha256,hash);assert.equal(body.confirmacionAccesible,'ACEPTO');assert.equal(body.consentimientoAceptado,true);assert.equal(docs.state.nativas,0);await docs.context.close();
  console.log('OK emisión y firma PDF: cancelación, confirmación y payload preservado');
}finally{await browser?.close();server.kill();}
