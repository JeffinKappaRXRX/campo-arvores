const assert=require('assert');globalThis.CampoRuaArvore=require('../docs/rua-arvore.js');const I=require('../docs/identificar.js');
const o={source:'street_view',panoId:'S2QraKv4a92_6B6yKLcP-A',panoLat:-7.6,panoLon:-72.6,heading:1,pitch:2,fov:40};
const t={id:'sv_1_1',species:'NAO ESPECIFICADO',note:'[STREET VIEW 08/2026] Prévia. Falta espécie: árvore isolada.',origin:o,sharedVersion:3,lat:-7.6,mtDistance:'1',updatedAt:'x'};
assert(I.pendente(t));assert(!I.pendente({...t,species:'FICUS'}));assert(!I.pendente({...t,id:'vera-1'}));assert(!I.pendente({...t,sharedDeleted:true}));
assert.equal(I.aba(t),'isolada');assert.equal(I.aba({...t,note:'x'}),'mata');assert.equal(I.aba({...t,note:'x',origin:null}),'drive');
const p=I.comEspecie(t,'FICUS',false);assert.equal(p.note,'[STREET VIEW 08/2026] Prévia. Espécie provável pela imagem, confirmar em campo.');assert.equal(p.sharedVersion,undefined);assert.equal(p.mtDistance,'1');assert.equal(p.updatedAt,'x');
assert.equal(I.comEspecie(p,'FICUS',true).note,'[STREET VIEW 08/2026] Prévia.');
const s=I.marcaSem(t,true);assert.equal(I.aba(s),'sem');assert.equal(I.aba(I.marcaSem(s,false)),'isolada');assert.equal(I.mun({municipality:'Mâncio Lima'}),'MANCIO LIMA');console.log('identificar OK');
