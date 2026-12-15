const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const stability=require('../docs/field-map-stability.js');

assert.equal(stability.lowResource({userAgent:'Mozilla/5.0 (Linux; Android 15; moto g06)'}),true);
assert.equal(stability.lowResource({userAgentData:{mobile:true},deviceMemory:8,hardwareConcurrency:8}),true);
assert.equal(stability.lowResource({userAgent:'Desktop',deviceMemory:4,hardwareConcurrency:8}),true);
assert.equal(stability.lowResource({userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}),false);
assert.equal(stability.choose({manual:'0',navigatorLike:{userAgent:'Android'}}),true,'mobile safety overrides a manual heavy mode');
assert.equal(stability.choose({manual:'0',interrupted:true,navigatorLike:{userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}}),true);
assert.equal(stability.choose({manual:'1',navigatorLike:{userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}}),true);
assert.equal(stability.choose({manual:'0',navigatorLike:{userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}}),false);

// guarda: a etapa que estava desenhando quando a aba morreu abre reduzida na próxima vez
const mem=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
{const st=mem();let g=stability.guard(st);assert.deepEqual(g.reducedList(),[]);
 g.begin('rota');               // aba morre aqui: end() nunca roda
 g=stability.guard(st);assert.deepEqual(g.previous,['rota']);assert.equal(g.reduced('rota'),true);assert.equal(g.reduced('pinos'),false);
 g.begin('pinos');g.end('pinos',0);
 g=stability.guard(st);assert.deepEqual(g.previous,[]);assert.equal(g.reduced('rota'),true,'continua reduzida por 24 h');
 g=stability.guard(st,()=>Date.now()+25*3600*1000);assert.equal(g.reduced('rota'),false,'volta ao normal depois de 24 h');
 g=stability.guard(null);g.begin('rede');g.end('rede',0);assert.equal(g.reduced('rede'),false,'sem armazenamento não quebra');}
const rf=fs.readFileSync(path.join(__dirname,'..','docs','route-field.js'),'utf8');
assert.match(rf,/if\(!lean&&geometry\.buffer\.length/,'faixa da rota fora no modo leve');
assert.match(rf,/CampoMapGuard\?\.begin\('rota'\)/);
const root=path.join(__dirname,'..','docs');
const geo=fs.readFileSync(path.join(root,'geo.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
assert.match(geo,/preferCanvas:true,renderer:fieldRenderer/);
assert.match(geo,/fieldMapLight\?240:FIELD_NETWORK_LIMIT/);
assert.match(geo,/pinLight\?45:FIELD_PIN_LIMIT/);
// perto do chão (zoom 17+) mostra toda a rede e todas as árvores da área à vista, mesmo em celular fraco
assert.match(geo,/zoom>=FIELD_DETAIL_ZOOM-1\)return reduced\?1500:4000/);
assert.match(geo,/pinZoom>=FIELD_DETAIL_ZOOM-1\?\(pinReduced\?400:1500\)/);
// abertura interrompida não prende o aparelho sem rede: recuperação só manual (?recuperar=1) e sem ficar gravada
assert.match(geo,/const fieldRecovery=recoveryRequest==='1';/);
assert.match(geo,/mapPreference\(fieldRecoveryKey,null\);/);
assert.match(fs.readFileSync('docs/app.js','utf8'),/if\(fieldRecovery\)\{[^}]*restoreFieldNetwork[^}]*initSharedTrees[^}]*return;/,'recuperação manual também abre a rede e as árvores da equipe');
{const st=mem();const g=stability.guard(st);g.mark('rede');assert.equal(stability.guard(st).reduced('rede'),true,'rede reduzida após abertura interrompida');}
assert.match(geo,/control\.disabled=fieldMapSafetyRequired/);
assert.match(geo,/fieldMapLight=fieldMapSafetyRequired\|\|event\.target\.checked/);
assert(html.indexOf('field-map-stability.js')<html.indexOf('geo.js'));
assert(sw.includes("'./field-map-stability.js'"));
console.log('PASS mobile map stability: automatic safe mode, interrupted-load recovery, Canvas renderer and bounded map volume.');
