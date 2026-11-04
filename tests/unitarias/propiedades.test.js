import test from 'node:test';
import assert from 'node:assert/strict';
import { Propiedad } from '../../src/dominio/entidades/Propiedad.js';
import { UnidadArrendable } from '../../src/dominio/entidades/UnidadArrendable.js';
import { GestionarPropiedades } from '../../src/aplicacion/casos-uso/GestionarPropiedades.js';
const propietario='00000000-0000-4000-8000-000000000001';
const datos={nombre:'Edificio Sol',tipo:'EDIFICIO',direccion:'Calle 1'};
const unidad={codigo:'h-101',tipo:'HABITACION',canonBase:'180.00'};
test('Propiedad de dominio valida sus atributos',()=>{
  assert.equal(new Propiedad({...datos,arrendadorId:propietario}).nombre,'Edificio Sol');
  assert.throws(()=>new Propiedad({...datos,tipo:'FALSO',arrendadorId:propietario}),{codigo:'TIPO_PROPIEDAD_INVALIDO'});
});
test('Código de unidad normalizado y canon validado',()=>{
  assert.equal(new UnidadArrendable({...unidad,propiedadId:'p1'}).codigo,'H-101');
  assert.throws(()=>new UnidadArrendable({...unidad,canonBase:'0',propiedadId:'p1'}),{codigo:'CANON_INVALIDO'});
});
test('Se rechazan códigos repetidos en una sola solicitud',async()=>{
  const r={buscarPropia:async()=>({id:'p1',arrendadorId:propietario})};
  await assert.rejects(()=>new GestionarPropiedades(r).agregarUnidades('p1',propietario,[unidad,{...unidad,codigo:'H-101'}]),{codigo:'CODIGO_DUPLICADO'});
});
test('No se puede agregar unidades a propiedad ajena',async()=>{
  const r={buscarPropia:async()=>null};
  await assert.rejects(()=>new GestionarPropiedades(r).agregarUnidades('p1',propietario,[unidad]),{codigo:'PROPIEDAD_NO_ENCONTRADA'});
});
test('Un arrendador no puede consultar una propiedad ajena',async()=>{
  const intruso='00000000-0000-4000-8000-000000000099';
  const r={buscarPropia:async(id,arrendadorId)=>id==='p1'&&arrendadorId===propietario?{id,arrendadorId}:null};
  await assert.rejects(()=>new GestionarPropiedades(r).obtener('p1',intruso),{codigo:'PROPIEDAD_NO_ENCONTRADA'});
});
test('La disponibilidad devuelve false si existen contratos solapados',async()=>{
  const r={buscarUnidadPropia:async()=>({id:'u1',habilitada:true}),consultarContratosSolapados:async()=>[{id:'c1'}]};
  const resultado=await new GestionarPropiedades(r).disponibilidad('u1',propietario,new Date(),new Date());
  assert.deepEqual(resultado,{disponible:false,motivo:'CONTRATO_SOLAPADO'});
});
