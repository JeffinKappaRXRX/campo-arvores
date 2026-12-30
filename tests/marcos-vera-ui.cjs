const assert=require('node:assert');const fs=require('node:fs');const {JSDOM}=require('jsdom');
// Leitura da planilha da última extração e escolha "só novas" na gestão. Dados fictícios.
const html=fs.readFileSync('docs/gestao.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,''),dom=new JSDOM(html,{url:'https://team.example/gestao.html',runScripts:'outside-only'}),w=dom.window,$=id=>w.document.getElementById(id);
let marcos=[],status=200;w.AbortSignal=AbortSignal;w.fetch=async path=>({ok:status===200,status,json:async()=>status!==200?{error:'Consulta não encontrada.'}:path.endsWith('/novas')?{pendentes:2,previas:1,repetidas:[{id:'b',especie:'Oiti <b>',poste:'P1',alimentador:'TST',igualA:'a',metros:1}],rows:[]}:{marcos}});
w.eval(fs.readFileSync('docs/exports.js','utf8'));w.eval(fs.readFileSync('docs/especies-vera.js','utf8'));w.eval(fs.readFileSync('docs/gestao-marcos-vera.js','utf8'));
const M=w.CampoMarcosVera,plain=v=>JSON.parse(JSON.stringify(v));
(async()=>{
 M.start({download(){},redownload(){}});
 status=404;await M.refresh();assert.equal($('marcosVera').hidden,true,'servidor sem marcos: painel segue como antes');assert.equal($('exportWhich').value,'todas');assert.equal(M.isNew(),false);
 status=200;await M.refresh();assert.equal($('marcoInicial').hidden,false);assert.equal(M.isNew(),false,'sem marco inicial não há extração só de novas');
 marcos=[{id:'m1',kind:'inicial',takenAt:'2026-12-17T20:00:00.000Z',total:3,actor:'<i>Ana</i>',arquivo:false}];await M.refresh();
 assert.equal(M.isNew(),true,'com marco, o padrão é só novas');assert.match($('marcoResumo').textContent,/17\/12\/2026.*3 árvores/);assert.match($('marcoNovas').textContent,/^2 árvores novas/);assert.equal($('marcosLista').querySelector('i'),null);assert.equal($('marcoRepetidasLista').querySelector('b'),null);
 assert.equal($('exportPreviasLabel').hidden,false);assert.match($('exportPreviasTexto').textContent,/1 prévia do Street View/);assert.equal(M.path('a=1'),'/api/control/vera-marcos/novas?a=1','prévia vai por padrão');$('exportPrevias').checked=false;assert.match(M.path('a=1'),/&previas=0$/);$('exportPrevias').checked=true;
 $('exportWhich').value='todas';$('exportWhich').onchange();assert.equal($('exportPreviasLabel').hidden,true);await M.refresh();assert.equal(M.isNew(),false,'a escolha da pessoa é mantida');
 const head=['ID','ESPECIE','LONGITUDE','LATITUDE','ALTURA','DATA','POSTE','DT BT','DT MT','DT AT','FOTO'],row=(foto,poste)=>['','Oiti',-67.8,-9.9,8,'17/12/2026',poste,'','','',foto];
 const got=plain(M.lines([{name:'Template VERA',rows:[head,row('fotos/arvore-abc-1/01.jpg','P1'),row('https://drive.example/x','P2'),row('','P3')]},{name:'Fotos',rows:[['ID do cadastro','POSTE','Nome da foto','Arquivo no ZIP','Pasta ou foto na origem','Situação'],['abc-1','P1','a','fotos/arvore-abc-1/01.jpg','',''],['def-2','P2','','','https://drive.example/x',''],['ghi-3','P9','a','fotos/arvore-ghi-3/01.jpg','','']]}]));
 assert.equal(got.total,3);assert.deepEqual(got.linhas.map(l=>[l.id,l.certo===true,l.poste||'']),[['abc-1',true,'P1'],['def-2',true,'P2'],['',false,'P3'],['ghi-3',true,'']]);
 const rel=plain(M.lines([{name:'csv',rows:[['ID árvore','Poste','Latitude','Longitude','Espécie','Origem da Criação','Observação'],['1','P1','="-9.9"','="-67.8"','OITI','Importado','Ok | ID DA ARVORE: abc-1 | NECESSITA DE PODA?: Sim'],['2','P2','="-9.8"','="-67.7"','JAMBO','Importado','Ok']]}]));
 assert.equal(rel.aceitas,true);assert.deepEqual(rel.linhas,[{id:'abc-1',certo:true,poste:'P1',especie:'OITI'},{poste:'P2',especie:'JAMBO',lat:'-9.8',lon:'-67.7'}],'relatório do VERA: ID do ÁRBORA na observação');
 assert.throws(()=>M.lines([{name:'x',rows:[['A','B']]}]),/Template VERA/);
 console.log('PASS marcos VERA na gestão');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
