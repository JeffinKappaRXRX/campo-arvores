// Agrupamento do mapa da gestão e listas de filtro com milhares de opções.
const assert=require('node:assert/strict'),fs=require('node:fs');
const G=require('../docs/gestao-grupos.js');
const items=Array.from({length:20000},(_,i)=>({lat:-10+(i%200)/900,lon:-68+Math.floor(i/200)/500,kind:i%4?'vera':'campo',ref:{id:i}}));
for(const zoom of [6,11,14,18]){
 const groups=G.clusters(items,zoom);
 assert.equal(groups.reduce((sum,group)=>sum+group.count,0),20000,'nenhuma árvore some no zoom '+zoom);
 assert.equal(groups.reduce((sum,group)=>sum+(group.kinds.campo||0),0),5000);
 for(const group of groups)assert(group.lat>=group.south-1e-9&&group.lat<=group.north+1e-9&&group.lon>=group.west-1e-9&&group.lon<=group.east+1e-9);
}
const mixed=G.clusters([{lat:-10,lon:-68,weight:900,bounds:[-68.1,-10.1,-67.9,-9.9],kind:'campo'},{lat:-10,lon:-68,kind:'vera',ref:{id:1}}],10);
assert.equal(mixed.length,1);assert.equal(mixed[0].count,901);assert.equal(mixed[0].only,null);assert.equal(mixed[0].west,-68.1);
assert.equal(G.clusters([items[0]],10)[0].only,items[0],'árvore isolada continua com o próprio ícone');
assert(G.limit(18)>G.limit(16)&&G.limit(16)>G.limit(12));
let JSDOM;try{({JSDOM}=require('jsdom'));}catch{console.log('PASS grupos (sem jsdom: filtro não testado)');process.exit(0);}
const dom=new JSDOM('<label>Chave<select id="s"></select></label>',{runScripts:'outside-only'}),w=dom.window,d=w.document;
w.eval(fs.readFileSync(__dirname+'/../docs/gestao-multiselect.js','utf8')+';window.M=GestaoMulti;');
const select=d.getElementById('s'),control=w.M.mount(select,'Chave','Todas'),pairs=Array.from({length:4700},(_,i)=>['K'+i,'Chave '+i]);
control.set(pairs,[]);
const menu=d.querySelector('details'),list=d.querySelector('.msel-lista'),query=menu.querySelector('input[type=search]');
assert.equal(list.children.length,0,'menu fechado não monta caixinhas');
(async()=>{
 menu.open=true;menu.dispatchEvent(new w.Event('toggle'));
 assert.equal(list.querySelectorAll('label').length,300);assert.match(list.textContent,/digite para encontrar/);
 query.value='chave 4699';query.oninput();
 assert.equal(list.querySelectorAll('label').length,1);
 let changes=0;select.addEventListener('change',()=>changes++);
 list.querySelector('input').checked=true;list.querySelector('input').dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.deepEqual([...w.M.selected(select)],['K4699']);assert.equal(changes,1);assert.equal(menu.querySelector('summary').textContent,'Chave 4699');
 query.value='chave 12';query.oninput();menu.querySelector('[data-all]').click();
 assert.equal(w.M.selected(select).length,1+pairs.filter(p=>p[1].includes('Chave 12')).length,'Marcar visíveis marca todos os encontrados, além dos já marcados');
 menu.querySelector('[data-clear]').click();assert.equal(w.M.selected(select).length,0);
 console.log('PASS grupos: soma preservada em todos os zooms, ícone próprio para árvore isolada e filtro leve com 4.700 opções');
})().catch(error=>{console.error(error);process.exitCode=1;});
