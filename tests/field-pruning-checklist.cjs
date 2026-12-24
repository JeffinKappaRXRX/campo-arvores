const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

const dom=new JSDOM('<div class="map-canvas"><div id="map"></div></div><input id="pole"><input id="lat"><p id="mapstatus"></p>',{
 url:'https://campo.test',runScripts:'outside-only'
});
const w=dom.window,$=selector=>w.document.querySelector(selector);
const point={post:'3563433',lat:-9.97,lon:-67.81,mo:3,routes:[]};
const neighborPoint={post:'6642851',lat:-9.9699,lon:-67.81,mo:1,routes:[]};
const rows=[
 {id:'vera-01',species:'Resedá',pole:'226-03563433',veraBase:true},
 {id:'tree-02',species:'Ipê',pole:3563433,lat:-9.97,lon:-67.81},
 {id:'tree-elsewhere',species:'Sibipiruna',pole:'6642851',lat:-9.97,lon:-67.81}
];
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.HTMLElement.prototype.scrollIntoView=()=>{};
w.L={DomEvent:{disableClickPropagation(){},disableScrollPropagation(){}}};
w.setInterval=()=>0;
w.sharedContext={};
w.view=()=>{};
w.confirm=()=>true;
w.scheduleDraft=()=>{};
w.visibleSharedTrees=()=>rows;
Object.defineProperty(w.navigator,'onLine',{value:false,configurable:true});
w.localStorage.setItem('arbora.pruning.points.v1',JSON.stringify({points:[point,neighborPoint]}));
w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'inspector-qa'}));
w.localStorage.setItem('arbora.pruning.outbox.v1',JSON.stringify([]));
w.eval(fs.readFileSync(new URL('../docs/map-viewport.js','file://'+__filename),'utf8'));
w.eval(fs.readFileSync(new URL('../docs/field-pruning-points.js','file://'+__filename),'utf8'));
const api=w.CampoPruningPoints;
const select=id=>$('[data-tree="'+id+'"]').click();
const confirm=()=>$('[data-confirm]').click();

api.open(point);
$('[data-go="yes"]').click();
assert($('[data-tree="tree-elsewhere"]'));
assert.equal($('[data-tree="tree-elsewhere"]').checked,false);
assert.match($('[data-tree="tree-elsewhere"]').closest('label').textContent,/6642851/);
assert.equal($('[data-confirm]').disabled,true);
select('vera-01');select('tree-02');
assert.equal($('[data-confirm]').disabled,true);
assert.match($('#pruningSummary').textContent,/2 de 3/);
confirm();
assert.equal(api.outbox().length,0);
$('[data-register]').click();
assert.equal($('#pole').value,'3563433');
assert.equal(w.sharedContext.pruningPost,'3563433');
assert.equal(api.outbox().length,0,'abrir formulário não confirma o poste');
rows.push({id:'new-tree',species:'Goiabeira',pole:point.post});
api.recordSaved(rows.at(-1),point.post,true);
assert.equal($('[data-tree="new-tree"]').checked,true);
assert.match($('#pruningSummary').textContent,/3 de 3/);
assert.equal(api.outbox().length,0,'salvar árvore não confirma o poste');
confirm();
assert.deepEqual(Array.from(api.outbox()[0].treeIds),['vera-01','tree-02','new-tree']);
assert.equal(api.outbox()[0].trees,3);

api.open(point);
$('[data-go="yes"]').click();
$('[data-step-n="-1"]').click();
assert.equal($('[data-confirm]').disabled,true,'quantidade menor pede desmarcar o excedente');
select('new-tree');
confirm();
assert.deepEqual(Array.from(api.outbox()[0].treeIds),['vera-01','tree-02']);
assert.equal(api.outbox()[0].trees,2);
assert.equal(api.outbox().length,1);
(async()=>{
 w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'other-inspector'}));
 assert.equal(api.answered(point),false,'outra conta não herda resposta pendente de envio');
 api.open(point);
 $('[data-go="yes"]').click();
 $('[data-neighbor="6642851"]').click();
 assert.match($('#pruningSheet').textContent,/Poste 6642851/);
 $('[data-go="yes"]').click();
 assert($('[data-tree="tree-elsewhere"]'));
 assert.equal(api.outbox().length,1,'ir ao ponto vizinho não responde o atual');
 api.open(point);
 $('[data-go="yes"]').click();
 $('[data-step-n="-1"]').click();
 select('tree-02');select('tree-elsewhere');
 assert.match($('#pruningRelinkNotice').textContent,/3563433/);
 assert.equal($('[data-confirm]').disabled,false);
 assert.equal(api.outbox().length,1,'marcar ainda não grava o novo vínculo');
 confirm();
 const direct=api.outbox().find(row=>row.operator==='other-inspector');
 assert.deepEqual(JSON.parse(JSON.stringify(direct.poleChanges)),[{id:'tree-elsewhere',from:'6642851'}]);
 assert.deepEqual(Array.from(direct.treeIds),['tree-02','tree-elsewhere']);
 assert.equal(rows.find(row=>row.id==='tree-elsewhere').pole,'6642851','offline mantém a edição na fila');
 assert.equal(w.sharedContext.pruningPost,'3563433','selecionar e confirmar não abre o formulário');

 w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'operator-skip'}));
 api.open(point);
 $('[data-next]').click();
 assert.equal($('#pruningSheet').open,false,'é possível sair e continuar com outro ponto pendente');
 assert.equal(api.answered(point),false,'seguir deixa o ponto atual pendente');

 w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'inspector-qa'}));
 w.records=[{id:'tree-02',pole:point.post,updatedAt:'new',sharedLocalVersion:'old'}];
 Object.defineProperty(w.navigator,'onLine',{value:true});
 w.AbortSignal=AbortSignal;
 let sent=0;
 w.fetch=async (url,options)=>{
  assert.equal(url,'/api/field/pruning-answer');
  sent++;
  return {ok:true,json:async()=>({answer:JSON.parse(options.body)})};
 };
 w.dispatchEvent(new w.Event('campo-shared-sync-finished'));
 await new Promise(setImmediate);
 assert.equal(sent,0,'a confirmação aguarda a edição do cadastro');
 w.records[0].sharedLocalVersion='new';
 w.dispatchEvent(new w.Event('campo-shared-sync-finished'));
 await new Promise(setImmediate);
 assert.equal(sent,1);
 assert.equal(api.outbox().length,1,'a outra conta mantém a confirmação dela');
 Object.defineProperty(w.navigator,'onLine',{value:false});
 let role='inspector';
 w.CampoAccount={current:()=>({id:'field-test',role})};
 w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'field-test'}));
 api.open(point);
 $('[data-answer="nao_existe"]').click();
 assert.match($('#pruningMsg').textContent,/GPS/);
 assert.equal(api.outbox().length,1,'inspetor sem GPS não consegue registrar ausência');

 role='admin';
 w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'admin-test'}));
 api.open(point);
 $('[data-go="main"]')?.click();
 assert.match($('#pruningSheet').textContent,/confirmar a ausência à distância/);
 $('[data-answer="nao_existe"]').click();
 const absent=api.outbox().find(row=>row.operator==='admin-test');
 assert.equal(absent.confirmationMode,'admin_remote');
 assert.equal(absent.adminConfirmation,true);
 assert.equal(absent.lat,null);
 assert.equal(absent.lon,null);
 assert.equal($('#pruningSheet').open,false);
 dom.window.close();
 console.log('PASS: poste exato, sugestão vizinha, correção consciente, navegação sem confirmar e fila offline.');
})().catch(error=>{dom.window.close();console.error(error);process.exitCode=1;});
