const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

const dom=new JSDOM('<div class="map-canvas"><div id="map"></div></div><input id="pole"><p id="mapstatus"></p>',{
 url:'https://campo.test',runScripts:'outside-only'
});
const w=dom.window,$=selector=>w.document.querySelector(selector);
const point={post:'3563433',lat:-9.97,lon:-67.81,mo:3,routes:[]};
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
w.visibleSharedTrees=()=>rows;
Object.defineProperty(w.navigator,'onLine',{value:false});
w.localStorage.setItem('arbora.pruning.points.v1',JSON.stringify({points:[point]}));
w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'inspector-qa'}));
w.localStorage.setItem('arbora.pruning.outbox.v1',JSON.stringify([]));
w.eval(fs.readFileSync(new URL('../docs/field-pruning-points.js','file://'+__filename),'utf8'));
const api=w.CampoPruningPoints;
const select=id=>$('[data-tree="'+id+'"]').click();
const confirm=()=>$('[data-confirm]').click();

api.open(point);
$('[data-go="yes"]').click();
assert.equal($('[data-tree="tree-elsewhere"]'),null);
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
w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'other-inspector'}));
assert.equal(api.answered(point),false,'outra conta não herda resposta pendente de envio');
dom.window.close();
console.log('PASS: seleção estrita por poste, novo cadastro, contagem ajustável e confirmação offline.');
