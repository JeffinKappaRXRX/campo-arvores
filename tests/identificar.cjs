const assert=require('assert');globalThis.CampoRuaArvore=require('../docs/rua-arvore.js');const I=require('../docs/identificar.js');
const o={source:'street_view',panoId:'S2QraKv4a92_6B6yKLcP-A',panoLat:-7.6,panoLon:-72.6,heading:1,pitch:2,fov:40};
const t={id:'sv_1_1',species:'NAO ESPECIFICADO',note:'[STREET VIEW 08/2026] Prévia. Falta espécie: árvore isolada.',origin:o,sharedVersion:3,lat:-7.6,mtDistance:'1',updatedAt:'x'};
assert(I.pendente(t));assert(!I.pendente({...t,species:'FICUS'}));assert(!I.pendente({...t,id:'vera-1'}));assert(!I.pendente({...t,sharedDeleted:true}));
assert.equal(I.aba(t),'isolada');assert.equal(I.aba({...t,note:'x'}),'mata');assert.equal(I.aba({...t,note:'x',origin:null}),'drive');
const p=I.comEspecie(t,'FICUS',false);assert.equal(p.note,'[STREET VIEW 08/2026] Prévia. Espécie provável pela imagem, confirmar em campo.');assert.equal(p.sharedVersion,undefined);assert.equal(p.mtDistance,'1');assert.equal(p.updatedAt,'x');
assert.equal(I.comEspecie(p,'FICUS',true).note,'[STREET VIEW 08/2026] Prévia.');
const s=I.marcaSem(t,true);assert.equal(I.aba(s),'sem');assert.equal(I.aba(I.marcaSem(s,false)),'isolada');assert.equal(I.mun({municipality:'Mâncio Lima'}),'MANCIO LIMA');console.log('identificar OK');
const S=require('../docs/identificar-sub.js');
// Poste 8340311: a câmera tem que virar para a mangueira (sudeste), e não para a árvore do fundo.
const cam={lat:-10.9373188,lon:-69.5665157},m=S.mira(cam,{lat:-10.93743,lon:-69.566436},12);
assert(m.heading>140&&m.heading<150,m.heading);assert(m.fov>=30&&m.fov<=75&&m.pitch>=2&&m.pitch<=25);
assert(Math.abs(S.metros(cam,{lat:-10.93743,lon:-69.566436})-15)<1);
const antes={id:'a',lat:1,lon:2,origin:{...o},mtDistance:'2',updatedAt:'x',createdAt:'y'},dep=S.reposiciona({...antes},{lat:-10.9374301,lon:-69.5664359},m,{mtDistance:'0.5'});
assert.equal(dep.lat,-10.93743);assert.equal(dep.origin.panoId,o.panoId);assert.equal(dep.origin.heading,m.heading);assert.equal(dep.updatedAt,'x');assert.equal(dep.mtDistance,'0.5');assert.equal(antes.origin.heading,1);
assert.equal(S.numero('0,5'),'0.5');assert.equal(S.numero('abc'),null);assert.equal(S.numero(''),null);
assert.deepEqual(S.recorte({x:100,y:50},{x:50,y:10},{width:200},{width:400,height:300}),{x:100,y:20,w:100,h:80});
assert.equal(S.perto([[0,0,0,0,0,0,0,0,0,0,[-69566436,-10937430]],[0,0,0,0,0,0,0,0,0,0,[-67000000,-9000000]]],cam).length,1);console.log('identificar-sub OK');
