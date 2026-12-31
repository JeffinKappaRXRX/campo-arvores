// Ficha da árvore: data do cadastro, última poda e vezes podado, sempre pelo ID do poste. Dados fictícios.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const source=fs.readFileSync('docs/pole-pruning.js','utf8');
const rows=[['226-00107075560','A','','','','executada',2,'2025-03-10',0,0,'1'],['107075560','A','','','','executada',1,'2025-03-10',0,0,'2'],['107075560','A','','','','executada',1,'2026-08-05',0,0,'3'],['107075560','A','','','','pendente',1,'2026-12-01',0,0,'4'],['107075560','A','','','','executada',1,'2099-01-01',0,0,'5'],['999','A','','','','executada',1,'',0,0,'6']];
const wait=()=>new Promise(r=>setTimeout(r,25));
function page(answer,setup=()=>{}){
 const dom=new JSDOM('<dl id="d"></dl>',{url:'https://campo.test/',runScripts:'outside-only'}),w=dom.window,calls=[];
 w.fetch=async path=>{calls.push(path);const r=answer(path);if(r instanceof Error)throw r;return {ok:r!==undefined,status:r===undefined?404:200,json:async()=>r};};
 w.CampoAccount={current:()=>({id:'u1',role:'inspector'})};setup(w);
 vm.runInContext(source,dom.getInternalVMContext());
 const show=async record=>{const d=w.document.getElementById('d');d.textContent='';w.CampoPolePruning.mount(record,d);const first=d.textContent;await wait();return {first,rows:Object.fromEntries([...d.children].map(x=>[x.children[0].textContent,x.children[1].textContent]))};};
 return {w,calls,show};
}
(async()=>{
 let p=page(()=>({pole:{post:'107075560',last:'2026-08-05',times:2}}));const api=p.w.CampoPolePruning;
 const found=api.index(rows,'2026-12-31');assert.equal(found.size,1);assert.equal(found.get('107075560').times,2,'mesmo dia conta uma vez; pendente e futura não contam');assert.equal(found.get('107075560').last,'2026-08-05');
 assert.equal(api.dateBR('2026-12-31T03:00:00Z'),'30/12/2026','dia do Acre');assert.equal(api.dateBR('2026-12-30'),'30/12/2026');assert.equal(api.dateBR('3/4/2025 10:00'),'03/04/2025');assert.equal(api.dateBR('45000'),'');
 assert.equal(api.dateBR('2025-04-03T00:00:00Z'),'03/04/2025','data sem hora não volta um dia');
 const field={id:'a',pole:'226-0107075560',createdAt:'2026-12-20T15:00:00Z'};
 let r=await p.show(field);assert.match(r.first,/Consultando/,'a ficha abre antes da resposta');
 assert.deepEqual(r.rows,{'Data do cadastro':'20/12/2026','Última poda no poste':'05/08/2026','Vezes podado no poste':'2'});
 await p.show(field);assert.equal(p.calls.length,1,'segunda abertura usa o que já veio');
 p=page(()=>({pole:{last:'',times:0}}));r=await p.show(field);assert.equal(r.rows['Última poda no poste'],'Sem poda registrada');assert.equal(r.rows['Vezes podado no poste'],'0');
 r=await p.show({id:'b',createdAt:'2026-12-20T15:00:00Z'});assert.equal(r.rows['Última poda no poste'],'Sem ID do poste');assert.equal(p.calls.length,1,'sem poste não consulta');
 // API ainda sem a consulta: some da ficha, não repete o pedido e não quebra.
 p=page(()=>({points:[]}));r=await p.show(field);assert.deepEqual(Object.keys(r.rows),['Data do cadastro']);await p.show({...field,pole:'5'});assert.equal(p.calls.length,1);
 p=page(()=>({points:[]}),w=>w.CampoPruningPoints={points:()=>[{post:'107075560',lastDay:'2026-08-05',orders:3,pending:false}]});r=await p.show(field);assert.equal(r.rows['Última poda no poste'],'05/08/2026');assert.equal('Vezes podado no poste' in r.rows,false,'total incerto não aparece');
 p=page(()=>Error('rede'));r=await p.show(field);assert.deepEqual(Object.keys(r.rows),['Data do cadastro']);
 p=page(()=>({}),w=>Object.defineProperty(w.navigator,'onLine',{value:false}));r=await p.show(field);assert.match(r.rows['Última poda no poste'],/Sem internet/);assert.equal(p.calls.length,0);
 // Administrador no Campo: base única, uma vez.
 p=page(path=>path.startsWith('/api/vera/')?{rows}:{points:[]},w=>w.CampoAccount.current=()=>({id:'adm',role:'admin'}));r=await p.show(field);assert.equal(r.rows['Vezes podado no poste'],'2');await p.show({...field,pole:'77'});assert.equal(p.calls.filter(c=>c.startsWith('/api/vera/')).length,1);
 // Levantamento VERA: nunca apresenta a data da atualização como se fosse a do cadastro.
 p=page(path=>path.startsWith('/api/shared/history')?{snapshots:[{kind:'version',record:{}},{kind:'baseline',sourceId:'vera-9',record:{sourceDate:'2025-04-03'}}]}:{pole:{last:'',times:0}},w=>w.veraBaseRow=()=>({ano:2025}));
 r=await p.show({id:'vera-9',pole:'5',createdAt:'2026-12-20T15:00:00Z'});assert.match(r.first,/^Data do cadastro2025/);assert.equal(r.rows['Data do cadastro'],'03/04/2025');
 // Gestão: usa a base MO PODA que o painel já tem.
 p=page(()=>undefined,w=>{w.GestaoVeraBridge={pruning:null,pruningHistory:async()=>w.GestaoVeraBridge.pruning={rows}};});r=await p.show(field);assert.equal(r.rows['Vezes podado no poste'],'2');assert.equal(p.calls.length,0);
 p.w.document.body.innerHTML='<div id="b"><div class="detail-grid"><div><span>Poste</span><strong>1</strong></div><div><span>DAP</span><strong>2</strong></div></div></div>';const body=p.w.document.getElementById('b');p.w.CampoPolePruning.compact(body,['Poste']);assert.equal(body.querySelector('.detail-grid').textContent,'Poste1');assert.equal(body.querySelector('details .detail-grid').textContent,'DAP2','o resto fica em Mais detalhes');
 p=page(()=>undefined,w=>{w.localStorage.setItem('arbora.pole.pruning.v1','{quebrado');w.CampoAccount.current=()=>{throw Error('x');};});r=await p.show(field);assert.equal(r.rows['Data do cadastro'],'20/12/2026','falha nunca derruba a ficha');
 console.log('Poda por poste na ficha: OK.');
})().catch(e=>{console.error(e);process.exit(1);});
