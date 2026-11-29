'use strict';
(()=>{
 const root=document.getElementById('veraProgress');
 if(!root)return;
 const core=CampoVeraProgress;
 const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco'}).format(new Date());
 const km=metres=>(metres/1000).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:3});
 const int=value=>value.toLocaleString('pt-BR');
 const stamp=timestamp=>new Date(timestamp).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco',dateStyle:'short',timeStyle:'short'});
 const dateBR=value=>value.split('-').reverse().join('/');
 const monthName=value=>new Date(value+'-15T12:00:00Z').toLocaleString('pt-BR',{month:'short',timeZone:'America/Rio_Branco'});
 const dateLabel=value=>value.length===7?monthName(value):value.slice(8,10)+'/'+value.slice(5,7);
 const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 root.innerHTML=`
  <div class="panel-head"><h3 id="veraProgressTitle">Avanço de inspeção VERA · EAC</h3></div>
  <p data-progress="status" class="small" role="status"></p>
  <div class="vera-progress-filters">
   <label>Visão<select data-progress="view"><option value="day">Por dia</option><option value="month" selected>Por mês</option></select></label>
   <label data-progress="monthLabel" hidden>Mês<input type="month" data-progress="month" min="2025-01"></label>
   <label data-progress="yearLabel">Ano<input type="number" data-progress="year" min="2025" max="2099" step="1"></label>
   <label>Alimentador<select data-progress="feeder"><option value="">Todos</option></select></label>
   <label>Trecho<select data-progress="section"><option value="12">T1 + T2</option><option value="">Todos</option><option value="1">T1</option><option value="2">T2</option><option value="3">T3</option></select></label>
  </div>
  <h4>Avanço acumulado no parque por trecho</h4>
  <p data-progress="parkNote" class="small"></p>
  <div class="vera-progress-scroll" data-progress="park"></div>
  <section aria-label="Meta de cobertura e oportunidades">
   <h4>Meta de cobertura e oportunidades</h4>
   <div class="vera-progress-filters">
    <label>Escopo<select data-progress="opportunityScope"><option value="opportunity">T1 + T2 total e T3 urbano</option><option value="urban">Só urbano</option><option value="rural">Só rural</option><option value="all">Todos os trechos e zonas</option></select></label>
    <label>Município<select data-progress="municipality"><option value="">Todos</option></select></label>
    <label>Trecho<select data-progress="opportunitySection"><option value="">Todos do escopo</option><option value="12">T1 + T2</option><option value="1">T1</option><option value="2">T2</option><option value="3">T3</option></select></label>
    <label>Buscar chave ou alimentador<input type="search" data-progress="opportunitySearch"></label>
   </div>
   <div class="vera-progress-scroll" data-progress="opportunitySummary"></div>
   <details data-progress="pendingDetails"><summary data-progress="pendingTitle">Municípios e chaves pendentes</summary>
    <div class="vera-progress-scroll" data-progress="pendingCities"></div>
    <div class="vera-progress-scroll" data-progress="pendingKeys"></div>
    <div class="vera-progress-actions"><button type="button" data-progress="previousKeyPage">Anterior</button><span data-progress="keyPage"></span><button type="button" data-progress="nextKeyPage">Próxima</button></div>
   </details>
   <p class="small" role="status" data-progress="pendingMapStatus"></p>
  </section>
  <div class="vera-progress-totals" data-progress="totals"></div>
  <div class="vera-progress-scroll" data-progress="periods"></div>
  <p class="small" data-progress="routeNote"></p>
  <p class="small" data-progress="treeNote"></p>
  <details data-progress="details"><summary>Alimentadores, chaves e vãos</summary>
   <div class="vera-progress-scroll" data-progress="feeders"></div>
   <label>Buscar alimentador, chave ou ID do vão<input type="search" data-progress="spanQuery"></label>
   <div class="vera-progress-scroll" data-progress="spans"></div>
  </details>
  <h4>Meta pactuada e antecipação por ano</h4>
  <div class="vera-progress-scroll" data-progress="annual"></div>
  <p class="small" data-progress="annualNote"></p>
  <details data-progress="orderDetails"><summary>Ordens de serviço VERA · SGM</summary>
   <label>Situação<select data-progress="orderStatus"><option value="executada">Executadas no período</option><option value="pendente">Pendentes atuais</option></select></label>
   <div class="vera-progress-scroll" data-progress="orders"></div>
  </details>
  <details id="moPodaHistorico" data-progress="pruningDetails"><summary>Histórico de manutenção · MO PODA por ponto</summary>
   <div class="vera-progress-filters">
    <label>Situação<select data-progress="pruningStatus"><option value="pendente">Pontos de poda pendentes</option><option value="executada">Execuções no período</option></select></label>
    <label>Buscar poste, OS ou chave<input type="search" data-progress="pruningSearch"></label>
   </div>
   <button type="button" data-progress="pruningMap">Ver pontos no mapa</button>
   <p class="small" role="status" data-progress="pruningNote"></p>
   <div class="vera-progress-scroll" data-progress="pruningTable"></div>
   <div class="vera-progress-actions"><button type="button" data-progress="previousPruningPage">Anterior</button><span data-progress="pruningPage"></span><button type="button" data-progress="nextPruningPage">Próxima</button></div>
  </details>
  <div class="vera-progress-actions">
   <button type="button" data-progress="reload">Atualizar avanço</button>
   <details><summary>Enviar histórico VERA</summary>
    <label>Extrato histórico JSON<input type="file" data-progress="file" accept=".json,application/json"></label>
   </details>
   <details><summary>Enviar cadastro completo de vãos</summary>
    <label>Cadastro de vãos JSON<input type="file" data-progress="parkFile" accept=".json,application/json"></label>
   </details>
   <details><summary>Enviar pontos MO PODA</summary>
    <label>Extrato MO PODA JSON<input type="file" data-progress="pruningFile" accept=".json,application/json"></label>
   </details>
  </div>`;
 const get=name=>root.querySelector('[data-progress="'+name+'"]');
 let history,sgm,historyUpdatedAt,sgmUpdatedAt,snapshot={},ledger=null,selection=null;
 let park=null,parkUpdatedAt=null,parkSource=null,parkAt='',covered=null,parkError='',dec=null,decUpdatedAt=null;
 let pruning=null,pruningError='',pruningLoading=false,keyPage=0,pruningPage=0,ranges=null,mapRequest=0;
 let generation=0,lastLoad=0,pending=false,requestError='';
 const setupDate=localDay();
 get('month').value=setupDate.slice(0,7);
 get('year').value=setupDate.slice(0,4);
 function table(target,labels,rows,empty){
  if(!rows.length){target.replaceChildren(el('p',empty));return;}
  const out=el('table'),head=out.createTHead().insertRow();
  for(const label of labels){const cell=el('th',label);cell.scope='col';head.append(cell);}
  const body=out.createTBody();
  for(const row of rows){
   const tr=body.insertRow();
   for(const content of row){const cell=tr.insertCell();if(content instanceof Node)cell.append(content);else cell.textContent=content;}
  }
  target.replaceChildren(out);
 }
 function summary(target,value,label){
  const item=el('div');item.append(el('strong',value),el('span',label));target.append(item);
 }
 function options(){
  const field=get('view').value,year=get('year').value;
  return {field,period:field==='day'?get('month').value:year,feeder:get('feeder').value,section:get('section').value};
 }
 function rebuild(){
  ledger=core.ledger(history||{},sgm||{},snapshot);
  covered=null;
  ranges=null;
  const feeders=[...new Set([
   ...ledger.credited.map(row=>row.feeder),...ledger.trees.map(row=>row[1]),...ledger.orders.map(row=>row.feeder),
   ...(park?.totals.map(row=>row.feeder)||[])
  ])].filter(Boolean).sort();
  const choice=get('feeder').value;
  get('feeder').replaceChildren(new Option('Todos',''),...feeders.map(feeder=>new Option(feeder,feeder)));
  get('feeder').value=feeders.includes(choice)?choice:'';
  render();
 }
 function renderSpans(){
  if(!ledger||!selection||!get('details').open)return;
  const {period,field,feeder,section}=options(),query=get('spanQuery').value.trim().toUpperCase();
  if(!period)return;
  const rows=ledger.credited.filter(row=>row.day.startsWith(field==='day'?period.slice(0,7):period.slice(0,4))&&
   (!feeder||row.feeder===feeder)&&(!section||(section==='12'?['1','2'].includes(row.section):row.section===section))&&
   (!query||[row.feeder,row.block,row.id].some(value=>value.includes(query))));
  table(get('feeders'),['Alimentador','Rede vistoriada (km)','Rotas ARBORA (km)'],selection.feeders
   .filter(row=>!query||row.feeder.includes(query)).map(row=>[row.feeder,km(row.metres),km(row.routeMetres)]),
   'Nenhum alimentador no recorte.');
  const spanTarget=get('spans');
  table(spanTarget,['Alimentador','Chave','Vão','Data','km','Fonte'],rows.slice(0,250).map(row=>
   [row.feeder,row.block||'—',row.id,dateLabel(row.day),km(row.metres),row.source]),'Nenhum vão neste recorte.');
  if(rows.length>250)spanTarget.prepend(el('p','Primeiros 250 de '+int(rows.length)+' lançamentos. Use a busca para detalhar.'));
 }
 function renderOrders(){
  if(!selection||!get('orderDetails').open)return;
  const status=get('orderStatus').value;
  const orders=selection.orders.filter(order=>order.status===status).sort((a,b)=>b.day.localeCompare(a.day)||a.number.localeCompare(b.number));
  table(get('orders'),['OS','Alimentador / chave','Término','Inspetor / equipe','Vínculo'],orders.map(order=>[
   order.number||order.id,[order.feeder,order.block].filter(Boolean).join(' · ')||'—',
   order.day?dateLabel(order.day)+'/'+order.day.slice(0,4):'—',[order.inspector,order.team].filter(Boolean).join(' · ')||'—',order.link
  ]),'Nenhuma OS nesta situação.');
 }
 function renderPark({period,field,feeder},today){
  const target=get('park'),info=get('parkNote');
  if(!park){
   target.replaceChildren(el('p',parkError||'Envie o cadastro completo de vãos para calcular o total e o saldo do parque.'));
   info.textContent='';
   return;
  }
  const [year,month]=period.split('-').map(Number);
  const end=field==='day'?period+'-'+new Date(Date.UTC(year,month,0)).getUTCDate():period+'-12-31';
  const asOf=end<today?end:today;
  if(!covered||parkAt!==asOf){covered=core.parkCoverage(ledger,park,asOf);parkAt=asOf;ranges=null;}
  const groups=core.parkReport(covered,feeder);
  info.textContent=(feeder||'EAC')+' · Todos os trechos · até '+dateBR(asOf)+
   ' · Cadastro de '+stamp(parkSource.modified)+(parkError?' · '+parkError:'');
  table(target,['Trecho','Parque (km)','Vistoriado (km)','A vistoriar (km)','Avanço','Vãos concluídos / total'],groups.map(row=>[
   row.section==='total'?'Total':row.section?'T'+row.section:'Sem classificação',km(row.total),km(row.done),km(row.pending),
   row.progress==null?'—':row.progress.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1}),
   int(row.complete)+' / '+int(row.spans)+(row.partial?' · '+int(row.partial)+' parciais':'')
  ]),'');
 }
 const percent=value=>value==null?'—':value.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1});
 const lineSummary=row=>[km(row.total),km(row.done),km(row.pending),percent(row.progress),int(row.spans-row.complete)];
 function button(label,run){
  const node=el('button',label);node.type='button';node.onclick=run;return node;
 }
 function pagination(n,size,index,prev,next,label){
  const pages=Math.max(1,Math.ceil(n/size)),page=Math.min(index,pages-1);
  get(prev).disabled=page===0;get(next).disabled=page===pages-1;
  get(label).textContent=(page+1)+' de '+pages;
  return page;
 }
 function renderOpportunity(feeder){
  const target=get('opportunitySummary');
  if(!park?.territorial||!covered){
   target.replaceChildren(el('p','O detalhamento requer o cadastro de vãos com chave, zona e município.'));
   return;
  }
  const select=get('municipality'),chosen=select.value;
  const municipalities=[...new Set(covered.map(row=>row.municipality).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  select.replaceChildren(new Option('Todos',''),...municipalities.map(city=>new Option(city,city)));
  select.value=municipalities.includes(chosen)?chosen:'';
  const result=core.opportunities(covered,{scope:get('opportunityScope').value,feeder,municipality:select.value,
   section:get('opportunitySection').value,query:get('opportunitySearch').value.trim()});
  const cols=['Meta (km)','Vistoriado (km)','Falta (km)','Avanço','Vãos pendentes'];
  table(target,['Escopo',...cols],[['Total do recorte',...lineSummary(result.total)],
   ...result.sections.map(row=>[row.section?'T'+row.section+(row.zone?' '+row.zone.toLowerCase():''):'Sem trecho',...lineSummary(row)])],'');
  const keys=result.keys.filter(row=>row.pending>0),cities=result.municipalities.filter(row=>row.pending>0);
  get('pendingTitle').textContent='Municípios e chaves pendentes · '+int(cities.filter(row=>row.municipality).length)+' municípios · '+int(new Set(keys.filter(row=>row.block).map(row=>row.feeder+'\n'+row.block)).size)+' chaves';
  if(!get('pendingDetails').open)return;
  table(get('pendingCities'),['Município',...cols],cities.map(row=>[row.municipality?
   button(row.municipality,()=>{select.value=row.municipality;keyPage=0;render();}):'Sem município',...lineSummary(row)]),'Nenhum município com saldo neste recorte.');
  keyPage=pagination(keys.length,40,keyPage,'previousKeyPage','nextKeyPage','keyPage');
  table(get('pendingKeys'),['Município','Alimentador','Chave',...cols,'Ações'],keys.slice(keyPage*40,(keyPage+1)*40).map(row=>{
   const actions=el('div');
   actions.append(button('Ver no mapa',()=>void showKey(row,false)),button('Planejar saldo',()=>void showKey(row,true)));
   return [[...row.municipalities].sort().join(', ')||'—',row.feeder||'—',row.block||'Sem chave',...lineSummary(row),actions];
  }),'Nenhuma chave com saldo neste recorte.');
 }
 async function showKey(row,dispatch){
  const msg=get('pendingMapStatus'),token=++mapRequest;
  if(!park||!row.feeder)return;
  msg.textContent='Carregando vãos pendentes…';
  try{
   ranges??=core.rangesAt(ledger.events,parkAt);
   const wanted=core.pendingSpans(park,row.groups,ranges);
   const result=await window.CampoControlMap.routeNetwork({feeders:[row.feeder],blocks:row.block?[row.block]:[],spanIds:[...wanted.keys()]});
   if(token!==mapRequest||!window.CampoControl.authorized())return;
   const spans=[],seen=new Set();
   for(const feature of result.features){
    try{
     const span=CampoRoutes.feature(feature);
     if(wanted.has(span.id)&&!seen.has(span.id)){spans.push(span);seen.add(span.id);}
    }catch{/* A geometria inválida segue no saldo, sem traçado. */}
   }
   if(!spans.length)throw Error('A rede instalada não retornou geometria para os vãos pendentes deste recorte.');
   if(dispatch){
    window.CampoRoutePlanner?.planOpportunity(spans);
   }else{
    const lines=CampoRoutes.mapLines(spans,wanted).pending;
    await loadPruning();
    if(token!==mapRequest||!window.CampoControl.authorized())return;
    const points=pruningPoints('pendente','',row.feeder,row.block).filter(point=>point.lat!==null);
    window.CampoControlMap.inspectionPendencies(lines,points);
   }
   const missing=wanted.size-spans.length;
   msg.textContent=int(spans.length)+' vãos pendentes encontrados na rede.'+(missing?' '+int(missing)+' sem geometria neste recorte.':'');
  }catch(e){if(token===mapRequest)msg.textContent=e.message;}
 }
 function pruningPoints(state,query='',feeder='',block=''){
  const groups=new Map(),scope=get('opportunityScope').value,period=options().period,today=localDay(),q=query.trim().toUpperCase();
  const municipality=get('municipality').value,sectionFilter=get('opportunitySection').value;
  const cityBlocks=municipality?new Set(park?.totals.filter(row=>row.municipality===municipality&&row.block)
   .map(row=>row.feeder+'\n'+row.block)):null;
  for(const row of pruning?.rows||[]){
   const [id,f,b,section,zone,status,quantity,day,lat,lon,order]=row;
   if(status!==state||feeder&&f!==feeder||block&&b!==block||
    cityBlocks&&!cityBlocks.has(f+'\n'+b)||sectionFilter&&(sectionFilter==='12'?!['1','2'].includes(section):sectionFilter!==section)||
    status==='executada'&&(!day.startsWith(period)||day>today)||
    scope==='urban'&&zone!=='URBANO'||scope==='rural'&&zone!=='RURAL'||
    scope==='opportunity'&&!(['1','2'].includes(section)||section==='3'&&zone==='URBANO')||
    q&&![id,b,f,order].some(v=>v.includes(q)))continue;
   if(!groups.has(id))groups.set(id,{id,lat,lon,feeder:f,block:b,items:[],known:[]});
   const point=groups.get(id);
   if(point.lat===null&&lat!==null)Object.assign(point,{lat,lon});
   point.items.push({quantity,day,order});
   if(quantity!==null)point.known.push(quantity);
  }
  return [...groups.values()].map(point=>{
   const value=point.known.length?(state==='pendente'?Math.max(...point.known):point.known.reduce((n,x)=>n+x,0)):null;
   return {...point,value,label:point.id+' · '+(value===null?'Quantidade não informada':value+' árvore(s)')};
  }).sort((a,b)=>(b.value??-1)-(a.value??-1)||a.id.localeCompare(b.id));
 }
 function renderPruning(){
  if(!get('pruningDetails').open)return;
  const status=get('pruningStatus').value,points=pruningPoints(status,get('pruningSearch').value,get('feeder').value);
  get('pruningMap').disabled=!points.some(point=>point.lat!==null);
  get('pruningNote').textContent=pruningLoading?'Carregando pontos MO PODA…':pruningError||
   int(points.length)+' ponto(s) · '+int(points.filter(point=>point.lat===null).length)+' sem coordenadas · '+
   (status==='pendente'?'Maior QTD PODA entre as OS pendentes no mesmo ponto.':'Soma da QTD PODA das OS executadas no período.');
  pruningPage=pagination(points.length,30,pruningPage,'previousPruningPage','nextPruningPage','pruningPage');
  table(get('pruningTable'),['Ponto / poste','Alimentador','Chave','Árvores','OS · QTD PODA'],points.slice(pruningPage*30,(pruningPage+1)*30).map(point=>{
   const detail=el('details');detail.append(el('summary',int(point.items.length)+' OS'));
   for(const row of point.items)detail.append(el('p',[row.order,row.day&&dateBR(row.day),row.quantity??'—'].filter(value=>value!=='').join(' · ')));
   return [point.id,point.feeder||'—',point.block||'—',point.value??'—',detail];
  }),'Nenhum ponto MO PODA no recorte.');
 }
 async function loadPruning(){
  if(pruningLoading||pruning||!window.CampoControl?.authorized())return;
  const current=generation;
  pruningLoading=true;renderPruning();
  try{
   const result=await window.CampoControl.api('/api/vera/progress?dataset=pruning');
   if(current===generation){pruning=result;pruningError='';}
  }catch(e){if(current===generation)pruningError=e.message;}
  finally{if(current===generation){pruningLoading=false;renderPruning();}}
 }
 function render(){
  const filter=options(),{field,period}=filter;
  get('monthLabel').hidden=field!=='day';
  get('yearLabel').hidden=field!=='month';
  if(!ledger||!period)return;
  const today=localDay();
  renderPark(filter,today);
  renderOpportunity(filter.feeder);
  renderPruning();
  selection=core.select(ledger,filter);
  const {periods,metres,routeMetres,netRouteMetres,trees,orders}=selection;
  const totals=get('totals');
  totals.replaceChildren();
  summary(totals,km(metres)+' km','Rede vistoriada');
  summary(totals,Array.isArray(snapshot.visits)?km(routeMetres)+' km':'–','Rotas confirmadas no ARBORA');
  get('routeNote').textContent=routeMetres>0?km(netRouteMetres)+' km das rotas entraram no total consolidado após cruzar os vãos com VERA e SGM.':'';
  summary(totals,history?int(trees):'—','Árvores da planilha');
  summary(totals,orders.filter(row=>row.status==='executada').length.toLocaleString('pt-BR'),'OS executadas no período');
  summary(totals,orders.filter(row=>row.status==='pendente').length.toLocaleString('pt-BR'),sgm?'OS pendentes':'OS pendentes na planilha');
  if(dec){
   const count=dec.counts.reduce((total,[day,feeder,n])=>total+(day<=today&&day.startsWith(period)&&feeder===filter.feeder?n:0),0);
   summary(totals,int(count),'Ocorrências DEC/FEC · todos os trechos');
  }
  table(get('periods'),[field==='day'?'Dia':'Mês','km','km acum.','Árvores','Árv. acum.'],periods.map(row=>[
   dateLabel(row.when),km(row.metres),km(row.accumulated),history?int(row.trees):'—',history?int(row.accumulatedTrees):'—'
  ]),'Sem lançamentos no período selecionado.');
  get('treeNote').textContent=ledger.trees.some(([day])=>day>today&&day.startsWith(period))?'A planilha contém árvores com data posterior a hoje neste recorte. Consulte os meses na tabela.':'';
  const goals=core.annual(ledger,today);
  table(get('annual'),['Ano','Meta (km)','Real do ano','Antecipado¹','Saldo da meta'],goals.map(row=>[
   String(row.year),km(row.target),km(row.realised),km(row.advance),km(row.pending)
  ]),'');
  const historic=ledger.credited.filter(row=>row.day.startsWith('2025-')&&['1','2'].includes(row.section)).reduce((n,row)=>n+row.metres,0);
  get('annualNote').textContent=(history?'Base 2025 (T1 + T2) '+km(historic)+' km. ':'')+
   '¹ Crédito de anos anteriores do ciclo 2026–2028. A meta de 2026 considera T1 e T2. A tabela EAC independe do filtro de alimentador.';
  renderSpans();renderOrders();
 }
 function status(){
  const parts=[history?'Histórico VERA de 2025 e 2026':'Histórico VERA aguardando envio',
   sgm?'SGM · '+sgm.files.map(file=>file.name+' de '+stamp(file.modified)).join(' / ')+
    (sgmUpdatedAt?' · recebido '+stamp(sgmUpdatedAt):''):'SGM diário aguardando primeiro envio',
   dec?'DEC/FEC · ocorrências até '+dateBR(dec.lastDay)+
    ' · arquivo mais recente '+stamp(dec.files.map(file=>file.modified).reduce((latest,date)=>Date.parse(date)>Date.parse(latest)?date:latest))+
    (decUpdatedAt?' · recebido '+stamp(decUpdatedAt):''):
    'DEC/FEC diário aguardando primeiro envio'];
  get('status').textContent=requestError||parts.join(' · ');
 }
 async function load(force=false){
  if(!window.CampoControl?.authorized()||pending||(!force&&Date.now()-lastLoad<300000))return;
  const current=generation;
  pending=true;
  get('reload').disabled=true;
  try{
   const result=await window.CampoControl.api('/api/vera/progress');
   if(current!==generation)return;
   ({history,sgm,historyUpdatedAt,sgmUpdatedAt,dec,decUpdatedAt}=result);
   requestError='';
   lastLoad=Date.now();
   if(!result.parkUpdatedAt){park=null;parkUpdatedAt=null;parkError='';}
   else if(result.parkUpdatedAt!==parkUpdatedAt){
    try{
     const catalogue=await window.CampoControl.api('/api/vera/progress?dataset=park');
     if(current!==generation)return;
     park=core.parkCatalogue(catalogue);parkSource=catalogue.file;parkUpdatedAt=result.parkUpdatedAt;parkError='';
    }catch(error){if(current!==generation)return;parkError='Cadastro de vãos indisponível para atualização.';}
   }
   rebuild();
   if(get('pruningDetails').open)void loadPruning();
  }catch(error){if(current===generation)requestError=error.message+(historyUpdatedAt?' · Mantido o histórico anterior.':'');}
  finally{if(current===generation){pending=false;get('reload').disabled=false;status();}}
 }
 get('reload').onclick=()=>void load(true);
 for(const name of ['view','month','year','section','feeder'])get(name).addEventListener('change',render);
 get('spanQuery').addEventListener('input',renderSpans);
 get('details').addEventListener('toggle',renderSpans);
 get('orderDetails').addEventListener('toggle',renderOrders);
 get('orderStatus').addEventListener('change',renderOrders);
 for(const name of ['opportunityScope','municipality','opportunitySection','opportunitySearch']){
  get(name).addEventListener(name==='opportunitySearch'?'input':'change',()=>{keyPage=pruningPage=0;mapRequest++;render();});
 }
 get('pendingDetails').addEventListener('toggle',render);
 get('previousKeyPage').onclick=()=>{keyPage--;render();};
 get('nextKeyPage').onclick=()=>{keyPage++;render();};
 get('pruningDetails').addEventListener('toggle',()=>{if(get('pruningDetails').open){renderPruning();void loadPruning();}});
 for(const name of ['pruningStatus','pruningSearch'])get(name).addEventListener(name==='pruningStatus'?'change':'input',()=>{pruningPage=0;renderPruning();});
 get('previousPruningPage').onclick=()=>{pruningPage--;renderPruning();};
 get('nextPruningPage').onclick=()=>{pruningPage++;renderPruning();};
 get('pruningMap').onclick=()=>{
  const points=pruningPoints(get('pruningStatus').value,get('pruningSearch').value,get('feeder').value).filter(point=>point.lat!==null);
  window.CampoControlMap.inspectionPendencies([],points);
 };
 for(const [id,url,label] of [
  ['file','/api/vera/progress','o histórico VERA'],
  ['parkFile','/api/vera/progress?dataset=park','o cadastro completo de vãos'],
  ['pruningFile','/api/vera/progress?dataset=pruning','os pontos de poda']
 ]){
  get(id).addEventListener('change',async event=>{
   const input=event.target,file=input.files[0];
   if(!file)return;
   try{
    if(file.size>8000000)throw Error('O arquivo excede 8 MB.');
    const body=JSON.parse(await file.text());
    if(!confirm('Atualizar '+label+' no painel de gestão?'))return;
    input.disabled=true;
    await window.CampoControl.api(url,body);
    if(id==='pruningFile'){pruning=null;await loadPruning();}
    await load(true);
   }catch(error){get('status').textContent=error.message;}
   finally{input.value='';input.disabled=false;}
  });
 }
 window.addEventListener('campo-control-logout',()=>{
  generation++;lastLoad=0;pending=false;requestError='';
  history=sgm=historyUpdatedAt=sgmUpdatedAt=null;snapshot={};ledger=selection=null;
  park=parkUpdatedAt=parkSource=covered=dec=decUpdatedAt=null;parkAt=parkError='';
  pruning=null;pruningError='';pruningLoading=false;keyPage=pruningPage=0;ranges=null;mapRequest++;
  for(const name of ['annual','annualNote','periods','routeNote','treeNote','feeders','spans','orders','totals','status','park','parkNote','opportunitySummary','pendingCities','pendingKeys','pruningTable','pendingMapStatus','pruningNote'])get(name).replaceChildren();
  get('feeder').replaceChildren(new Option('Todos',''));
  get('reload').disabled=false;
 });
 function openHistoryLink(){
  if(location.hash!=='#moPodaHistorico')return;
  get('pruningDetails').open=true;
  requestAnimationFrame(()=>get('pruningDetails').scrollIntoView({block:'start'}));
 }
 window.addEventListener('hashchange',openHistoryLink);
 openHistoryLink();
 window.CampoVeraDashboard={load,updateRoutes(state){snapshot=state;rebuild();void load();}};
})();
