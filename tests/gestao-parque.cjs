const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const html=fs.readFileSync('docs/gestao.html','utf8');
const trees=[{id:'1',poste:'000103',vao:'MT-103/104',classe:'CRÍTICO',prioridade:90,ano:2026,trecho:'T1',chave:'RBR1',alimentador:'TAN-01I2',clientes:5000,especies:'GUAPURUVU',acao:'Supressão (com compensação SEMEIA)',verificacao:'CONFIRMADA',lat:-9.9,lon:-67.8,piloto:1,urlFoto:'https://energisa-my.sharepoint.com/foto.jpg',urlPasta:'https://evil.example/x',motivo:'alcança a MT'},{id:'2',classe:'ALTO',prioridade:50,ano:2025,trecho:'T2',chave:'RBR2',clientes:100,especies:'<img src=x onerror=alert(1)>, OITI',acao:'Poda de limpeza',verificacao:'PLAUSÍVEL',lat:-9.8,lon:-67.7,obsFoto:'<script>alert(2)</script>'},{id:'3',classe:'SEM RISCO',prioridade:1,ano:2025,especies:'OITI',lat:null,lon:null}];
(async()=>{const dom=new JSDOM(html,{url:'https://campo.test/gestao.html',runScripts:'outside-only'}),w=dom.window,d=w.document,paths=[];w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};w.setInterval=()=>0;
 const markers=[],chain=m=>({bindTooltip(t){m.tooltip=t;return this;},on(){return this;},addTo(){return this;}});w.L={canvas:()=>({}),layerGroup:()=>({addTo(){return this;},clearLayers(){markers.length=0;}}),CircleMarker:{extend:()=>function(ll,o){const m={ll,o};markers.push(m);return chain(m);}},DomEvent:{stopPropagation(){}}};
 let reviewBody=null,fresh=false;w.CampoControl={authorized:()=>true,openRecord:async()=>{},api:async(p,body)=>{paths.push(p);if(p==='/api/vera/review'){reviewBody=body;return {id:body.id,review:body.verificacao?{tree_id:body.id,verificacao:body.verificacao,obs:body.obs,actor:'Admin',updated_at:'2026-11-02T12:00:00Z'}:null};}if(p.startsWith('/api/vera/trees'))return {generation:'gen-1',updatedAt:'2026-11-02T12:00:00Z',trees,referencia:{clientesMax:5000,alimentadores:{'TAN-01I2':{clientes:5000,trecho:'T1',vendaval:'Não'}}}};if(p==='/api/vera/live')return {deleted:[],merged:[],records:[...(fresh?[{id:'campo-novo',species:'Oiti',feeder:'TAN-01I2'}]:[]),{id:'campo-1',pole:'P-105',span:'BT-105/106',species:'Guapuruvu',height:20,mtDistance:.2,lat:-9.9,lon:-67.8,feeder:'TAN-01I2',createdAt:'2026-11-02T12:00:00Z'},{id:'campo-2',species:'Oiti',height:5,mtDistance:4,lat:-9.2,lon:-67.1,feeder:'X',createdAt:'2026-11-02T12:00:00Z'}]};if(p.startsWith('/api/vera/photo'))return {image:'data:image/jpeg;base64,/9j/AA=='};throw Error('Endpoint inesperado '+p);}};
 for(const f of ['docs/gestao-layers.js','docs/campo-risco.js','docs/parque-registros.js','docs/gestao-parque.js'])vm.runInContext(fs.readFileSync(f,'utf8'),dom.getInternalVMContext());
 // Catálogo: dado pessoal e camada pesada não entram por padrão; perfil do app de campo é preservado.
 const G=w.CampoGestaoLayers,base=n=>({table_name:n,columns:['Id','Name','Alimentador'],count:400000});for(const n of ['00_eo_consumidor','Leituras2026 — Faturamento','Embargos_IBAMA','15_Ponto_Entrega','Book_de_projetos'])assert.equal(G.info(n).index,false,n+' não indexa por padrão');for(const n of ['17_Vaos_MT','13_Postes','01_Transformador'])assert.equal(G.info(n).index,true,n);assert.equal(G.prepare(base('17_Vaos_MT')).mapping.feeder,'Alimentador');const kept={...base('MT — 17_vaos_mt'),profile:{classification:'MT',mapping:{feeder:'X'},style:{color:'#123'}}};assert.equal(G.prepare(kept).profile.style.color,'#123');assert.equal(G.inScale('13_Postes',12),false);assert.equal(G.inScale('13_Postes',16),true);assert.equal(G.inScale('17_Vaos_MT',8),true);
 const small=[{table_name:'MT — 17_vaos_mt',count:10}];assert.equal(await G.choose(small),small,'Rede_Campo pequena continua direta');const pending=G.choose([base('17_Vaos_MT'),base('00_eo_consumidor')]);assert(d.getElementById('layerChoiceDialog').open);assert.equal(d.querySelector('[data-choice="00_eo_consumidor"]').checked,false);d.getElementById('layerChoiceOk').click();assert.deepEqual((await pending).map(l=>l.table_name),['17_Vaos_MT']);const cancel=G.choose([base('00_eo_consumidor')]);d.getElementById('layerChoiceCancel').click();assert.equal(await cancel,null);
 // Parque.
 w.CampoParque.attach({createPane:()=>({style:{}})});await w.CampoParque.load();await new Promise(r=>setTimeout(r,10));assert.equal(d.querySelectorAll('.risco-metric').length,6);assert.equal(d.querySelectorAll('#riscoTable tbody tr').length,5,'base + campo');assert.equal(markers.length,2,'inspeção do campo não vira segundo marcador; sem coordenada não vira ponto');assert.equal(w.CampoParque.filtered().find(t=>t.id==='campo-1').duplicataDe,'1','mesma espécie no mesmo lugar');assert.equal(w.CampoParque.filtered().find(t=>t.id==='campo-2').duplicata,'');assert.equal(w.CampoParque.liveVisible('campo-2'),true);assert.equal(d.querySelectorAll('.pilot-card').length,1);
 assert.equal(w.CampoParque.treeCounts().get('TAN-01I2'),2,'conta os cadastros ativos da base e do campo');
 w.CampoControlMap={matchesRouteTree:tree=>tree.id==='1'};
 w.CampoParque.repaintRouteTrees();assert.equal(markers.length,1);
 delete w.CampoControlMap;w.CampoParque.repaintRouteTrees();assert.equal(markers.length,2);
 assert.equal(d.querySelector('#riscoTable img,#riscoTable script'),null,'texto da planilha nunca vira HTML');assert.equal(d.querySelector('#risco select option img'),null);
 const set=(k,v)=>{const s=d.querySelector('#risco [data-filter='+k+']');s.value=v;s.dispatchEvent(new w.Event('change'));};set('origem','Base VERA');set('classe','CRÍTICO + ALTO');assert.equal(w.CampoParque.filtered().length,2);assert.equal(w.CampoParque.liveVisible('campo-2'),false,'filtro do parque também esconde o pino do campo');assert.equal(d.querySelector('#parqueMenu [data-filter=classe]').value,'CRÍTICO + ALTO','os dois filtros ficam iguais');set('trecho','T1');assert.equal(w.CampoParque.filtered().length,1);assert.equal(markers.length,1,'mapa acompanha o filtro');d.querySelector('[data-preset="3"]').click();assert.equal(w.CampoParque.filtered().length,5);d.querySelector('[data-preset="1"]').click();assert.deepEqual([...w.CampoParque.filtered()].map(t=>t.id),['1'],'prévia sem foto conferida não entra na lista SEMEIA');d.querySelector('[data-preset="3"]').click();
 assert.equal(paths.filter(p=>p.startsWith('/api/vera/photo')).length,1,'só as miniaturas do piloto carregam com a página');
 // Ficha: só link do SharePoint da empresa; endereço externo vindo da base é descartado.
 w.CampoParque.openTree('1');// Conferência da inspeção do campo: sobe para a lista SEMEIA só depois de confirmada.
 const semeia=()=>{d.querySelector('[data-preset="1"]').click();const ids=w.CampoParque.filtered().map(t=>t.id);d.querySelector('[data-preset="3"]').click();return ids;};assert(!semeia().includes('campo-1'));const box=d.createElement('div');d.body.append(box);w.CampoParque.liveDetails('campo-1',box);assert.match(box.textContent,/Risco em prévia/);box.querySelector('[data-review-obs]').value='<b>copa</b>';box.querySelector('[data-review="CONFIRMADA"]').click();await new Promise(r=>setTimeout(r,10));assert.equal(reviewBody.verificacao,'CONFIRMADA');assert.equal(reviewBody.id,'campo-1');assert.match(box.textContent,/conferido pela foto/);assert.equal(box.querySelector('.live-risk b'),null,'observação não vira HTML');assert(semeia().includes('campo-1'),'confirmada entra na lista SEMEIA');box.querySelector('[data-review=""]').click();await new Promise(r=>setTimeout(r,10));assert(!semeia().includes('campo-1'),'desfazer tira da lista');
 const links=[...d.querySelectorAll('#recordBody a')].map(a=>a.href);assert(links.includes('https://energisa-my.sharepoint.com/foto.jpg'));assert(!links.some(l=>l.includes('evil.example')));w.CampoParque.openTree('2');assert.equal(d.querySelector('#recordBody script,#recordBody img'),null);
 // IDs de rede nas últimas colunas, no CSV filtrado e no dossiê.
 const labels=[...d.querySelectorAll('#riscoTable th button')].map(b=>b.textContent);
 assert.deepEqual(labels.slice(-2),['ID do poste','ID do vão']);
 for(const [id,poste,vao] of [['1','000103','MT-103/104'],['campo-1','P-105','BT-105/106']]){
  const row=d.querySelector('#riscoTable [data-vera="'+id+'"]').closest('tr');
  assert.deepEqual([...row.cells].slice(-3,-1).map(td=>td.textContent),[poste,vao]);
 }
 let csvBlob,dossierHTML;
 w.Blob=Blob;w.URL.createObjectURL=blob=>{csvBlob=blob;return 'blob:test';};
 w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=function(){};
 set('origem','Base VERA');
 d.getElementById('riscoExport').click();
 await new Promise(r=>setTimeout(r,10));
 const csv=(await csvBlob.text()).split('\r\n');
 assert.match(csv[0],/;"ID do poste";"ID do vão"$/);
 assert.match(csv.find(line=>line.startsWith('"1";')),/;"000103";"MT-103\/104"$/);
 assert.match(csv.find(line=>line.startsWith('"3";')),/;"";""$/);
 assert(!csv.some(line=>line.startsWith('"campo-1";')));
 d.querySelector('[data-preset="3"]').click();
 set('alimentador','TAN-01I2');
 fresh=true;
 d.getElementById('riscoExport').click();
 await new Promise(r=>setTimeout(r,10));
 assert.match(await csvBlob.text(),/"campo-novo";/,'consulta o cadastro recém-sincronizado');
 assert.equal(d.getElementById('riscoExportStatus').textContent,'3 cadastros exportados.');
 set('alimentador','');
 set('origem','Base VERA');
 w.open=()=>({document:{body:{},open(){},write(html){dossierHTML=html;},close(){}}});
 d.getElementById('riscoDossie').click();
 await new Promise(r=>setTimeout(r,10));
 assert.match(dossierHTML,/<th>ID do poste<\/th><td>000103<\/td>/);
 assert.match(dossierHTML,/<th>ID do vão<\/th><td>MT-103\/104<\/td>/);
 // Base ainda não enviada não quebra a tela.
 await new Promise(r=>setTimeout(r,20));dom.window.close();console.log('PASS parque: camadas pessoais fora por padrão, escala por camada, escolha/cancelamento, filtros sincronizados com mapa, miniaturas sob demanda, sem injeção de HTML e links só do SharePoint.');})().catch(e=>{console.error(e);process.exitCode=1;});
