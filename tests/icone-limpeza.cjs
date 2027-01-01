const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../docs/tree-map-icon.js'),'utf8');
const I=vm.runInNewContext(src+';CampoTreeMapIcon');
assert.equal(I.kind({species:'LIMPEZA DE FAIXA',grouped:'sim'}),'faixa');
assert.equal(I.kind({species:'LIMPEZA DE FAIXA 101 A 500 M²'}),'faixa');
assert.equal(I.kind({especies:'trepadeira'},true),'faixa');
assert.equal(I.kind({species:'JAMBOLAO',grouped:'sim'}),true);
assert.equal(I.kind({species:'JAMBOLAO',grouped:'nao'}),false);
assert.equal(I.kind({species:'',grouped:''}),false);
assert.equal(I.kind({qtd:3},true),true);
assert.equal(new Set(['faixa',true,false].map(I.path)).size,3);
assert.equal(I.label('faixa'),'Limpeza · ');assert.equal(I.label(false),'');
assert(I.svg('faixa','#123').includes('#123'));
// Chamadas antigas continuam valendo.
assert.equal(I.grouped({grouped:'sim'}),true);
console.log('PASS: limpeza de faixa e trepadeira com ícone próprio; árvore e agrupamento inalterados.');
