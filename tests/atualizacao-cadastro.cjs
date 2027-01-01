const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom'),{indexedDB}=require('fake-indexeddb');
const A=require('../docs/atualizacao-cadastro.js');
// Regra
const b={mt:true,mtDistance:'4.5',bt:false,btDistance:''};
assert.equal(A.remedida(b,{...b,lat:1,height:9}),false);
assert.equal(A.remedida(b,{...b,mtDistance:4.505}),false);
assert.equal(A.remedida(b,{...b,mtDistance:'3'}),true);
assert.equal(A.remedida(b,{...b,mt:false,mtDistance:''}),true);
assert.equal(A.remedida(b,{...b,bt:true,btDistance:'0.5'}),false,'preencher lacuna é complemento');
assert.equal(A.remedida({...b,at:true,atDistance:2},b),false,'rede que a lista não traz não conta');
// Template: data da nova medição vence a do levantamento
const T=require('../docs/vera-template.js'),H=T.COLUNAS,row=H.map(h=>({ID:'70',ESPECIE:'OITI',DATA:'05/09/2025',LATITUDE:-9.9,LONGITUDE:-67.8,ALTURA:6,POSTE:'1',DAP:15,'DT MT':3,ALIMENTADOR:'X'})[h]??'');
const ctx=r=>T.contexto([{id:'70',data:r?'01/01/2027':'05/09/2025',remedida:r,poste:'1'}],[]),data=r=>T.completar(H,row,'vera-70',ctx(r)).row[H.indexOf('DATA')];
assert.equal(data(true),'01/01/2027');assert.equal(data(undefined),'05/09/2025');
// Ficha
globalThis.CampoAtualizacao=A;const P=require('../docs/pole-pruning.js');
globalThis.veraBaseRow=()=>({...b,ano:2025});
assert.equal(P.created({id:'vera-70',...b,createdAt:'2027-01-01T15:00:00Z'}),'2025');
assert.equal(P.created({id:'vera-70',...b,mtDistance:'1',createdAt:'2027-01-01T15:00:00Z'}),'01/01/2027');
// Imagem da rua continua achável depois que o GPS troca a origem
const R=require('../docs/rua-arvore.js'),sv={source:'street_view',panoId:'mUbUXBTpPg29_96bJttNXQ',panoLat:-10.3,panoLon:-67.3,heading:136,pitch:15,fov:50};
assert.ok(R.camera({origin:{lat:1},measurements:{streetView:sv}}));
// Formulário real
const dom=new JSDOM(fs.readFileSync('docs/index.html','utf8'),{url:'https://campo.test',runScripts:'outside-only'}),w=dom.window;
Object.defineProperty(w,'crypto',{value:globalThis.crypto});
Object.assign(w,{indexedDB,structuredClone,sharedContext:{},fieldMap:null,updateMapPosition(){},renderInspectionPins(){},renderSyncStatus(){},syncLabel:()=>'',receiptValid:()=>false,driveBusy:false,syncAutomatic:false,syncDestination:'google',renderPlantResult(){},refreshDistanceUnits(){},confirm:()=>true,scrollTo(){},fetch:async()=>{throw Error('rede');}});w.HTMLElement.prototype.scrollIntoView=function(){};
const run=s=>vm.runInContext(s,dom.getInternalVMContext());
for(const f of ['distance-units.js','draft-store.js','record-index.js','atualizacao-cadastro.js','inspection-rules.js'])run(fs.readFileSync('docs/'+f,'utf8'));
run(fs.readFileSync('docs/app.js','utf8').split('\n').filter(l=>!l.startsWith("window.addEventListener('DOMContentLoaded'")).join('\n'));
run(fs.readFileSync('docs/field-reliability.js','utf8').split('\n').find(l=>l.startsWith('function fieldSignature(')));run(fs.readFileSync('docs/plant.js','utf8'));
run("stamped=async()=>'a';CampoInspectionRules.formMissing=()=>[];");
const $=id=>w.document.getElementById(id),submit=()=>$('form').onsubmit({preventDefault(){},submitter:w.document.querySelector('.actions button[type=submit]')});
const velha='2025-09-05T12:00:00.000Z',rec={id:'t1',editing:'t1',createdAt:velha,updatedAt:velha,inspector:'A',feeder:'F',lat:-9.9,lon:-67.8,height:'6',mt:true,mtDistance:'4.5',bt:true,btDistance:'0.5',photos:[{id:'v1',name:'v',original:'data:image/jpeg;base64,AA=='}],origin:sv};
const abre=(x={})=>run('restore('+JSON.stringify({...rec,...x})+')'),lido=id=>run("readLocalRecord('"+id+"')"),foto=n=>run("photos.push({id:'n"+n+"',name:'n',original:'data:image/jpeg;base64,B"+n+"'});renderPhotos()");
(async()=>{
 await run('openFieldDatabase()');
 // 1. Reposicionou: mesma data, mesma foto
 abre();$('lat').value='-9.95';await submit();let r=await lido('t1');
 assert.equal(r.createdAt,velha);assert.equal(r.photos[0].id,'v1');assert.equal(r.lat,'-9.95');assert.equal(r.editBase,undefined);assert.equal(r.origin.panoId,sv.panoId);
 // 2. Mudou a MT: trava sem 3 fotos novas
 abre();$('mtDistance').value='100';$('mtDistance').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.equal($('photoMinimum').hidden,false);assert.match($('photoMinimum').textContent,/0 de 3/);
 await submit();assert.match($('formSaveStatus').textContent,/Faltam 3 fotos novas/);assert.equal((await lido('t1')).mtDistance,'4.5');
 // rascunho recuperado não perde a comparação
 const draft=await run("req('meta','readonly',s=>s.get('draft'))");run('restore('+JSON.stringify(draft)+')');assert.match($('photoMinimum').textContent,/0 de 3/);
 foto(1);foto(2);await submit();assert.match($('formSaveStatus').textContent,/Falta 1 foto nova/);
 foto(3);run("origin={lat:-9.9,lon:-67.8,accuracy:5,timestamp:'2027-01-01T00:00:00Z'}");await submit();r=await lido('t1');
 assert.ok(Date.now()-Date.parse(r.createdAt)<60000,'data de hoje');assert.equal(r.photos.map(p=>p.id).join(),'n1,n2,n3,v1');assert.equal(r.measurements.streetView.panoId,sv.panoId);
 // 3. Prévia da rua sem foto: completar lacuna salva sem exigir foto
 run(fs.readFileSync('docs/inspection-rules.js','utf8'));
 assert.equal(run("CampoInspectionRules.missing({id:'sv_1',photos:[]}).some(x=>x.field==='photos')"),false);
 assert.equal(run("CampoInspectionRules.missing({id:'abc',photos:[]}).some(x=>x.field==='photos')"),true);
 console.log('PASS atualização do cadastro');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
