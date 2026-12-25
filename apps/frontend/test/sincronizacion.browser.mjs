import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as esperar } from 'node:timers/promises';

export async function probarSincronizacion({ caso, entrega, abrir, dibujar, estado, sha256 }) {
  assert.equal(caso.original, null);
  const a = await abrir(caso.arr);
  const b = await abrir(caso.inq, true);
  const boton = (sesion, name) => (name === 'Ver seguimiento' ? sesion.page : sesion.page.getByRole('dialog')).getByRole('button', { name, exact: true });
  const texto = (sesion, name) => sesion.page.getByText(name, { exact: true }).waitFor({ timeout: 20000 });
  const confirmar = sesion => sesion.page.getByRole('alertdialog').getByRole('button', { name: 'Registrar consentimiento' }).click();
  const inicio = Date.now();
  try {
    const paginas = await Promise.all([a,b].map(sesion => sesion.page.evaluate(() => performance.timeOrigin)));
    for (const sesion of [a,b]) await boton(sesion,'Ver seguimiento').click();
    await texto(b,'Sin emitir');
    await boton(a,'Generar contrato PDF').click();
    await a.page.getByRole('alertdialog').getByRole('button',{name:'Emitir PDF'}).click();
    await texto(a,'Pendiente de firmas');
    const generado = Date.now();
    await texto(b,'Pendiente de firmas');
    console.log('PDF visible en B después de', Date.now()-generado, 'ms');
    for (const sesion of [a,b]) {
      await boton(sesion,'Revisar y firmar contrato').click();
      await sesion.page.getByRole('checkbox').check();
      await dibujar(sesion.page,sesion===b);
    }
    const lienzo = a.page.getByLabel('Área para dibujar firma');
    const trazo = await lienzo.evaluate(el=>el.toDataURL());
    await boton(b,'Confirmar firma').click();
    await confirmar(b);
    await texto(b,'Una parte ha firmado');
    const primera = Date.now();
    await texto(a,'Una parte ha firmado');
    assert.equal(await lienzo.evaluate(el=>el.toDataURL()),trazo);
    assert.ok(await a.page.getByRole('checkbox').isChecked());
    console.log('Firma de B visible en A después de',Date.now()-primera,'ms, lienzo intacto');
    await boton(a,'Confirmar firma').click();
    await confirmar(a);
    await texto(a,'Ambas partes firmaron');
    const segunda = Date.now();
    await texto(b,'Ambas partes firmaron');
    const [descarga] = await Promise.all([b.page.waitForEvent('download'),boton(b,'Descargar PDF firmado').click()]);
    assert.equal(sha256(await readFile(await descarga.path())),(await estado(caso,caso.arr)).firmado.sha256);
    console.log('PDF final visible en B y descargado con SHA-256 correcto después de', Date.now()-segunda,'ms');
    await a.context.setOffline(true);
    await a.page.waitForFunction(()=>!navigator.onLine);
    await boton(b,'Aceptar condiciones').click();
    await boton(b,'Aceptar condiciones').waitFor({state:'detached'});
    assert.equal(await boton(a,'Activar tras garantía').count(),0);
    await a.context.setOffline(false);
    await a.page.waitForFunction(()=>navigator.onLine);
    await boton(a,'Activar tras garantía').waitFor({timeout:20000});
    console.log('Reconexión y aceptación actualizada en A');
    const receptor = await abrir(entrega.arr);
    const solicitante = await abrir(entrega.inq);
    try {
      for (const sesion of [receptor,solicitante]) await boton(sesion,'Ver seguimiento').click();
      await boton(solicitante,'Solicitar entrega').click();
      await boton(receptor,'Confirmar entrega').click({timeout:20000});
      await receptor.page.getByRole('alertdialog').getByRole('button',{name:'Confirmar entrega'}).click();
      await boton(receptor,'Finalizar contrato').waitFor({timeout:20000});
      await solicitante.page.getByText('Unidad entregada; la finalización está disponible.').waitFor({timeout:20000});
      console.log('Solicitud y recepción de entrega sincronizadas');
    } finally { await receptor.context.close(); await solicitante.context.close(); }
    await esperar(Math.max(0, 125000 - (Date.now()-inicio)));
    for (const [indice,sesion] of [a,b].entries()) {
      console.log(sesion.contador);
      assert.equal(await sesion.page.evaluate(() => performance.timeOrigin),paginas[indice]);
      assert.equal(sesion.contador.navegaciones,1);
      assert.equal(sesion.contador.errores,0);
      assert.equal(sesion.contador.firmas,1);
      assert.ok(sesion.contador.consultas>=10);
      assert.ok(sesion.contador.consultas<40);
      await texto(sesion,'Ambas partes firmaron');
    }
    console.log('Dos sesiones abiertas durante',Math.round((Date.now()-inicio)/1000),'s, sin F5');
  } finally { await a.context.close(); await b.context.close(); }
}
