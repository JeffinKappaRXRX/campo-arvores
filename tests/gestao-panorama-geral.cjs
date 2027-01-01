const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');

const dom=new JSDOM('<div id="resumo"></div><div id="filters"></div><div id="cards"></div>',{
 url:'https://mapeamento-arvores.pages.dev/gestao.html',runScripts:'outside-only'
});
const w=dom.window,d=w.document;
const points=[
 {post:'1',section:'1',zone:'URBANO',mo:2,mapped:2},
 {post:'2',section:'2',zone:'RURAL',mo:3,mapped:0},
 {post:'3',section:'3',zone:'URBANO',mo:4,mapped:1},
 {post:'4',section:'3',zone:'RURAL',mo:5,mapped:0}
];
const trees=[
 {poste:'226-1',origem:'Base VERA',campoId:'vera-a'},
 {poste:'001',origem:'Campo (prévia)'},
 {poste:'3',origem:'Campo (prévia)',trecho:'T2',zona:'RURAL'},
 {poste:'8',origem:'Base VERA',trecho:'T2',zona:'Urbana'},
 {poste:'9',origem:'Campo (prévia)',trecho:'T3',zona:'R'},
 {poste:'10',origem:'Campo (prévia)'}
];
Object.assign(w,{
 CampoPotencialMO:{postId:value=>String(value).replace(/^226-0*|^0+/,'').trim(),points:()=>points,blockMunicipalities:()=>new Map()},
 CampoControl:{authorized:()=>true},
 GestaoVeraBridge:{pruning:{rows:[]},mapped:{trees:new Map()}},
 CampoParque:{unifiedSnapshot:()=>({catalogReady:true,trees})}
});
w.localStorage.setItem('arbora.gestao.panorama.geral',JSON.stringify({section:['1','2'],zone:[]}));
for(const file of ['gestao-multiselect.js','gestao-panorama-geral.js']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../docs',file),'utf8'),dom.getInternalVMContext());
}
const $=id=>d.getElementById(id);
const pick=(id,values)=>{
 for(const option of $(id).options)option.selected=values.includes(option.value);
 $(id).dispatchEvent(new w.Event('change',{bubbles:true}));
};
const counts=()=>Array.from($('pgCards').querySelectorAll('.metric > strong')).slice(0,2).map(el=>el.textContent);
const note=()=>$('pgCards').querySelector('.metric small').textContent;
(async()=>{
 try{
  w.dispatchEvent(new w.Event('campo-unified-data'));
  await new Promise(resolve=>w.setTimeout(resolve,245));
  assert.deepEqual(counts(),['3 registros','2 postes']);
  assert.match(note(),/1 de 2 postes pactuados/);
  assert.match(note(),/1 atualizados/);
  pick('pgZone',['RURAL']);
  assert.deepEqual(counts(),['0 registros','1 postes']);
  pick('pgPreset',['t3u']);
  assert.deepEqual(counts(),['1 registros','1 postes']);
  assert.match(note(),/1 de 1 postes pactuados/);
  pick('pgPreset',['t12','t3u']);
  assert.deepEqual(counts(),['4 registros','3 postes']);
  pick('pgPreset',[]);
  pick('pgSection',[]);
  pick('pgZone',[]);
  assert.deepEqual(counts(),['6 registros','4 postes']);
  // O mapa lê o mesmo filtro e é avisado quando ele muda.
  let avisos=0;w.addEventListener('gestao-panorama-filtro',()=>avisos++);pick('pgPreset',['t3u']);
  assert.equal([...w.GestaoPanorama.filtro().preset].join(),'t3u');assert.equal(avisos,1);
  assert.equal(w.GestaoPanorama.PRESETS.t3u.test({section:'3',zone:'URBANO'}),true);
  console.log('PASS mesmos filtros de trecho, perímetro e recortes no parque e nos pontos pactuados, com postes distintos.');
 }finally{dom.window.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
