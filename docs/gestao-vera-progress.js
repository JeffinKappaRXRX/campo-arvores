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
  <section id="veraFeederCoverage" aria-labelledby="veraFeederCoverageTitle">
   <h4 id="veraFeederCoverageTitle">Cobertura por alimentador e chave</h4>
   <p class="small" data-progress="feederCoverageNote"></p>
   <p class="small" data-progress="feederSourcesNote" role="status"></p>
   <p class="small" data-progress="manualStatus" role="status"></p>
   <dialog class="route-return-dialog" data-progress="manualDialog" aria-labelledby="veraManualTitle">
    <form data-progress="manualForm">
     <h4 id="veraManualTitle">Confirmar inspeção manual</h4>
     <p data-progress="manualSummary"></p>
     <label>Motivo ou referência da vistoria (opcional)
      <textarea data-progress="manualReason" maxlength="480" rows="3" placeholder="OS, relatório ou justificativa"></textarea>
     </label>
     <div class="route-buttons">
      <button type="submit" data-progress="manualSubmit">Confirmar saldo</button>
      <button type="button" data-progress="manualCancel">Cancelar</button>
     </div>
     <p class="small" data-progress="manualError" role="status"></p>
    </form>
   </dialog>
   <div class="vera-progress-filters vera-feeder-filters">
    <label>Escopo<select data-progress="feederScope"><option value="pactuado">Pactuado VERA · T1 + T2 geral e T3 urbano</option><option value="all">Rede geral · todos os trechos e perímetros</option></select></label>
    <label>Cobertura até<select data-progress="feederYear"><option value="">Todos os anos até hoje</option></select></label>
    <label>Alimentador<select data-progress="coverageFeeder"><option value="">Todos</option></select></label>
    <label>Trecho<select data-progress="feederSection"><option value="">Todos do escopo</option><option value="12" selected>T1 + T2</option><option value="1">T1</option><option value="2">T2</option><option value="3">T3</option></select></label>
    <label>Situação<select data-progress="feederStatus"><option value="">Todas</option><option value="complete">Inspecionados (100%)</option><option value="pending">A inspecionar (com saldo)</option><option value="partial">Inspecionados em parte</option><option value="uninspected">Sem vistoria registrada</option></select></label>
    <label>Chave<input type="search" list="veraFeederKeys" data-progress="feederKey" placeholder="Todas as chaves"></label>
    <datalist id="veraFeederKeys" data-progress="feederKeyList"></datalist>
    <label>Perímetro<select data-progress="feederPerimeter"><option value="">Todos</option><option value="RURAL">Rural</option><option value="URBANO">Urbano</option></select></label>
    <label>Conjunto<select data-progress="feederSet" disabled><option value="">Todos</option></select></label>
   </div>
   <div class="vera-progress-totals vera-feeder-totals" data-progress="feederCoverageTotals"></div>
   <div class="vera-manual-actions" data-progress="manualActions" hidden>
    <button type="button" data-progress="manualMarkAll">Marcar todas do filtro</button>
    <button type="button" data-progress="manualClear">Limpar seleção</button>
    <button type="button" data-progress="manualConfirmSelected">Confirmar selecionadas</button>
    <span class="small" data-progress="manualCount" role="status"></span>
   </div>
   <div class="vera-feeder-scroll" data-progress="feederCoverage"></div>
  </section>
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
    <label>OS de poda<select data-progress="pruningStatus"><option value="todos">Todos os pontos MO PODA</option><option value="pendente">Com OS pendente</option><option value="executada">Executadas no período</option></select></label>
    <label>Mapeamento<select data-progress="pruningCoverage"><option value="">Todos</option><option value="mapped">Postes mapeados</option><option value="unmapped">Postes a mapear</option><option value="difference">Diferenças em postes mapeados</option></select></label>
    <label>Zona<select data-progress="pruningZone"><option value="all">Todas</option><option value="urban">Urbana</option><option value="rural">Rural</option></select></label>
    <label>Buscar poste, OS, chave ou alimentador<input type="search" data-progress="pruningSearch"></label>
   </div>
   <div class="vera-progress-actions">
    <button type="button" data-progress="pruningMap">Ver postes no mapa</button>
    <button type="button" data-progress="pruningReload">Atualizar histórico</button>
   </div>
   <div class="vera-progress-totals" data-progress="pruningTotals"></div>
   <p class="small" role="status" data-progress="pruningNote"></p>
   <div class="vera-progress-scroll" data-progress="pruningTable"></div>
   <div class="vera-progress-actions">
    <button type="button" data-progress="markPruning">Selecionar diferenças do filtro</button>
    <button type="button" data-progress="clearPruning">Limpar seleção</button>
    <button type="button" data-progress="reviewPruningMap">Ver seleção no mapa</button>
    <button type="button" data-progress="reviewPruningCsv">Baixar lista para revisão</button>
    <span data-progress="pruningSelection"></span>
   </div>
   <div class="vera-progress-actions"><button type="button" data-progress="previousPruningPage">Anterior</button><span data-progress="pruningPage"></span><button type="button" data-progress="nextPruningPage">Próxima</button></div>
  </details>
  <div class="vera-progress-actions">
   <button type="button" data-progress="reload">Atualizar avanço</button>
   <details><summary>Enviar histórico VERA</summary>
    <label>Extrato histórico JSON<input type="file" data-progress="file" accept=".json,application/json"></label>
   </details>
  <details><summary>Atualizar base SGM</summary>
   <label>Extrato conciliado do SGM (sgm-vera.json)<input type="file" data-progress="sgmFile" accept=".json,application/json"></label>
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
 let manual=[],manualJob=null,manualSaving=false,keyCountsCache=null;
 const selectedManual=new Set();
 let eligibleManual=new Map(),manualByFeeder=new Map();
 let park=null,parkUpdatedAt=null,parkSource=null,parkAt='',covered=null,parkError='',dec=null,decUpdatedAt=null;
 let feederCovered=null,feederAt='',feederRanges=null;
 let pruning=null,pruningError='',pruningRequest=null,mapped=null,mappedError='',mappedRequest=null;
 let keyPage=0,pruningPage=0,ranges=null,mapRequest=0,pruningVisible=[];
 const selectedPruning=new Set(),expandedFeeders=new Set();
 let conjuntoRef=null,conjuntoGeneration=null,conjuntoLoading=false,conjuntoError='',feederKeySignature=null,feederSetSignature=null;
 let generation=0,lastLoad=0,pending=false,requestError='';
 const setupDate=localDay();
 get('month').value=setupDate.slice(0,7);
 get('year').value=setupDate.slice(0,4);
 function table(target,labels,rows,empty){
  if(!rows.length){target.replaceChildren(el('p',empty));return;}
  const out=el('table'),head=out.createTHead().insertRow();
  for(const label of labels){
   const cell=el('th');cell.scope='col';
   if(label instanceof Node)cell.append(label);else cell.textContent=label;
   head.append(cell);
  }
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
  ledger=core.ledger(history||{},sgm||{},snapshot,manual);
  covered=null;
  feederCovered=null;
  ranges=feederRanges=null;
  const feeders=[...new Set([
   ...ledger.credited.map(row=>row.feeder),...ledger.trees.map(row=>row[1]),...ledger.orders.map(row=>row.feeder),
   ...(park?.totals.map(row=>row.feeder)||[])
  ])].filter(Boolean).sort();
  for(const name of ['feeder','coverageFeeder']){
   const field=get(name),choice=field.value;
   field.replaceChildren(new Option('Todos',''),...feeders.map(feeder=>new Option(feeder,feeder)));
   field.value=feeders.includes(choice)?choice:'';
  }
  const years=[...new Set([localDay().slice(0,4),...ledger.events.map(event=>event.day.slice(0,4))])].sort().reverse();
  const yearField=get('feederYear'),year=yearField.value;
  yearField.replaceChildren(new Option('Todos os anos até hoje',''),...years.map(value=>new Option('Até o fim de '+value,value)));
  yearField.value=years.includes(year)?year:'';
  render();
  const today=localDay();
  const coverage=ledger&&park?(covered&&parkAt===today?covered:feederCovered&&feederAt===today?feederCovered:
   core.planningCoverage(ledger,park,today,true).coverage):[];
  lastCoverage=coverage;
  window.CampoCoverageProjection?.update({snapshot,coverage,historyUpdatedAt,parkUpdatedAt});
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
  if(!covered||parkAt!==asOf){
   const planning=feederCovered&&feederAt===asOf?{coverage:feederCovered,ranges:feederRanges}:core.planningCoverage(ledger,park,asOf,true);
   covered=planning.coverage;ranges=planning.ranges;parkAt=asOf;
  }
  const groups=core.parkReport(covered,feeder);
  info.textContent=(feeder||'EAC')+' · Todos os trechos · até '+dateBR(asOf)+
   ' · Cadastro de '+stamp(parkSource.modified)+(parkError?' · '+parkError:'');
  table(target,['Trecho','Parque (km)','Coberto (km)','A vistoriar (km)','Avanço','Vãos concluídos / total'],groups.map(row=>[
   row.section==='total'?'Total':row.section?'T'+row.section:'Sem classificação',km(row.total),km(row.done),km(row.pending),
   progressCell(row),
   int(row.complete)+' / '+int(row.spans)+(row.partial?' · '+int(row.partial)+' parciais':'')
  ]),'');
 }
 function progressCell(row){
  const value=percent(row.progress);
  if(row.done-row.measured<.001)return value;
  const cell=el('div');
  cell.className='vera-coverage-value';
  cell.append(el('strong',value),el('small',percent(row.measured/row.total)+' registrado'));
  return cell;
 }
 const coverageCells=row=>[progressCell(row),km(row.total),km(row.done),km(row.pending),
  row.lastInspection?dateBR(row.lastInspection):'—',row.sources.length?row.sources.join(' · '):'—'];
 const coverageLabels=['Avanço','Rede (km)','Coberto (km)','Falta (km)','Último registro','Fontes'];
 const manualKey=(feeder,row)=>CampoVeraFeederCoverage.treeKey(feeder,row.block);
 const canConfirmRow=row=>row.spans>row.complete&&row.pending>0;
 function paintManualSelection(){
  const count=selectedManual.size;
  get('manualActions').hidden=!eligibleManual.size;
  get('manualMarkAll').disabled=count===eligibleManual.size;
  get('manualClear').disabled=get('manualConfirmSelected').disabled=!count;
  get('manualCount').textContent=int(count)+' de '+int(eligibleManual.size)+' com saldo selecionadas';
  const coverage=get('feederCoverage');
  for(const input of coverage.querySelectorAll('[data-manual-key]'))
   input.checked=selectedManual.has(input.dataset.manualKey);
  for(const input of coverage.querySelectorAll('[data-manual-feeder]')){
   const keys=manualByFeeder.get(input.dataset.manualFeeder)||[];
   const checked=keys.filter(key=>selectedManual.has(key)).length;
   input.checked=checked>0&&checked===keys.length;
   input.indeterminate=checked>0&&checked<keys.length;
  }
 }
 function markManual(keys,checked){
  for(const key of keys){
   if(checked)selectedManual.add(key);else selectedManual.delete(key);
  }
  paintManualSelection();
 }
 function manualCheckbox(label,name,value,keys){
  const input=el('input');
  input.type='checkbox';
  input.dataset[name]=value;
  input.setAttribute('aria-label',label);
  input.onchange=()=>markManual(keys,input.checked);
  return input;
 }
 get('manualMarkAll').onclick=()=>markManual(eligibleManual.keys(),true);
 get('manualClear').onclick=()=>{selectedManual.clear();paintManualSelection();};
 get('manualConfirmSelected').onclick=()=>openManual([...selectedManual].map(key=>eligibleManual.get(key)));
 function openManual(rows){
  if(!rows.length||get('manualDialog').open)return;
  const items=rows.map(({feeder,row})=>({id:crypto.randomUUID(),feeder,block:row.block,groups:row.groups,
   pendingSpans:row.spans-row.complete,pendingMetres:row.pending}));
  manualJob={items,parkVersion:parkUpdatedAt,saved:0,metres:0,reason:null};
  const filters=[get('feederScope').selectedOptions[0]?.textContent,get('feederSection').selectedOptions[0]?.textContent,
   get('feederPerimeter').selectedOptions[0]?.textContent,get('feederSet').value].filter(Boolean);
  const scope=items.length===1?items[0].feeder+' · '+(items[0].block||'Sem chave'):int(items.length)+' chaves selecionadas';
  const spans=items.reduce((sum,item)=>sum+item.pendingSpans,0);
  const metres=items.reduce((sum,item)=>sum+item.pendingMetres,0);
  get('manualSummary').textContent=scope+' · '+int(spans)+' vãos com saldo · '+km(metres)+' km. Recorte: '+
   filters.join(' · ')+'. Confirme apenas a rede que já foi vistoriada.';
  get('manualForm').reset();
  get('manualReason').readOnly=false;
  get('manualSubmit').textContent=items.length===1?'Confirmar saldo':'Confirmar em massa';
  get('manualCancel').textContent='Cancelar';
  get('manualError').textContent='';get('manualStatus').textContent='';
  get('manualDialog').showModal();
 }
 get('manualCancel').onclick=()=>get('manualDialog').close();
 get('manualDialog').addEventListener('cancel',event=>{if(manualSaving)event.preventDefault();});
 get('manualForm').onsubmit=async event=>{
  event.preventDefault();
  if(!manualJob||manualSaving)return;
  const job=manualJob,current=generation;
  job.reason??=get('manualReason').value.trim();
  get('manualReason').readOnly=true;
  manualSaving=true;
  get('manualSubmit').disabled=get('manualCancel').disabled=true;
  const known=new Set(manual.map(record=>record.id));
  let changed=false;
  try{
   while(job.saved<job.items.length){
    const items=job.items.slice(job.saved,job.saved+24);
    get('manualError').textContent='Gravando… '+int(job.saved)+' de '+int(job.items.length)+' confirmadas.';
    const {manual:records}=await window.CampoControl.api('/api/vera/progress?dataset=manual',
     {items,parkVersion:job.parkVersion,reason:job.reason});
    if(current!==generation)return;
    if(!Array.isArray(records)||records.length!==items.length||records.some((record,index)=>record.id!==items[index].id))
     throw Error('O servidor não retornou o resultado completo da confirmação.');
    for(const record of records){
     if(!known.has(record.id)){manual.push(record);known.add(record.id);}
     selectedManual.delete(manualKey(record.feeder,record));
     job.metres+=record.metres;
    }
    job.saved+=records.length;
    changed=true;
   }
   get('manualDialog').close();
   get('manualStatus').textContent=job.saved===1?
    km(job.metres)+' km confirmados em '+job.items[0].feeder+' · '+(job.items[0].block||'Sem chave')+'.':
    int(job.saved)+' chaves confirmadas · '+km(job.metres)+' km.';
  }catch(error){
   if(current===generation){
    get('manualError').textContent=int(job.saved)+' de '+int(job.items.length)+' confirmadas. '+error.message;
    get('manualSubmit').textContent='Tentar novamente';
    get('manualCancel').textContent='Fechar';
   }
  }finally{
   manualSaving=false;get('manualSubmit').disabled=get('manualCancel').disabled=false;
   if(changed&&current===generation){rebuild();window.CampoRoutePlanner?.refresh?.();}
  }
 };
 function manualCell(feeder,row,canConfirm){
  const cell=el('div');
  if(canConfirm)cell.append(button('Confirmar saldo',()=>openManual([{feeder,row}])));
  if(row.sources.includes('Confirmação manual')){
   const log=el('details');log.append(el('summary','Histórico manual'));
   for(const record of manual.filter(item=>item.feeder===feeder&&item.block===row.block&&item.day<=feederAt)){
    log.append(el('p',stamp(record.createdAt)+' · '+record.actorName+' · '+km(record.metres)+' km · '+(record.reason||'Sem motivo informado')));
   }
   cell.append(log);
  }
  return cell.hasChildNodes()?cell:'—';
 }
 // As milhares de chaves só entram na página quando o campo Chave é usado.
 let feederKeys=[];
 function fillFeederKeys(){
  if(document.activeElement!==get('feederKey')){get('feederKeyList').replaceChildren();return;}
  get('feederKeyList').replaceChildren(...feederKeys.map(value=>new Option(value,value)));
 }
 function renderFeeders(){
  const target=get('feederCoverage'),totals=get('feederCoverageTotals'),note=get('feederCoverageNote');
  const sourcesNote=get('feederSourcesNote');
  totals.replaceChildren();
  eligibleManual=new Map();
  manualByFeeder=new Map();
  if(!park||!ledger){
   table(target,[],[],'Aguardando o cadastro completo de vãos.');
   note.textContent='';
   sourcesNote.textContent='';
   selectedManual.clear();
   paintManualSelection();
   return;
  }
  const today=localDay(),year=get('feederYear').value,end=year&&year+'-12-31',asOf=end&&end<today?end:today;
  if(!feederCovered||feederAt!==asOf){
   const planning=covered&&parkAt===asOf?{coverage:covered,ranges}:core.planningCoverage(ledger,park,asOf,true);
   feederCovered=planning.coverage;feederRanges=planning.ranges;
   feederAt=asOf;
  }
  const key=get('feederKey').value.trim(),selector=get('feederSet');
  const pactuado=get('feederScope').value==='pactuado',treeCounts=window.CampoParque?.treeCounts?.();
  const feederCore=CampoVeraFeederCoverage;
  if(treeCounts&&(keyCountsCache?.counts!==treeCounts||keyCountsCache?.park!==park)){
   const trees=window.CampoParque.unifiedSnapshot()?.trees||[];
   keyCountsCache={counts:treeCounts,park,byKey:feederCore.treeKeyCounts(trees,park,core.parkSpanIndex)};
  }
  const canConfirm=asOf===today&&park.territorial&&parkUpdatedAt;
  const result=CampoVeraFeederCoverage.feederReport(feederCovered,{feeder:get('coverageFeeder').value,section:get('feederSection').value,
   perimeter:get('feederPerimeter').value,block:key,conjunto:conjuntoRef?selector.value:'',status:get('feederStatus').value,
   reference:conjuntoRef,eligible:pactuado?core.pactuado:undefined});
  if(canConfirm){
   for(const {feeder,keys} of result.feeders){
    const pendingKeys=[];
    for(const row of keys){
     if(!canConfirmRow(row))continue;
     const id=manualKey(feeder,row);
     eligibleManual.set(id,{feeder,row});
     pendingKeys.push(id);
    }
    if(pendingKeys.length)manualByFeeder.set(feeder,pendingKeys);
   }
  }
  for(const id of selectedManual)if(!eligibleManual.has(id))selectedManual.delete(id);
  const keySignature=result.keys.join('|');
  if(feederKeySignature!==keySignature){
   feederKeySignature=keySignature;
   feederKeys=result.keys;fillFeederKeys();
  }
  const selected=selector.value,setOptions=[...new Set([...result.conjuntos,...(selected&&selected!=='unassigned'?[selected]:[])])];
  const setSignature=setOptions.join('|');
  if(feederSetSignature!==setSignature){
   feederSetSignature=setSignature;
   selector.replaceChildren(new Option('Todos',''),...setOptions.map(name=>new Option(name,name)),new Option('Sem conjunto vinculado','unassigned'));
   selector.value=selected;
  }
  selector.disabled=!conjuntoRef;
  const sectionLabel=get('feederSection').selectedOptions[0]?.textContent;
  note.textContent=(pactuado?'Pactuado VERA':'Rede geral')+(sectionLabel?' · '+sectionLabel:'')+' · Cobertura até '+dateBR(asOf)+
   ' · Rotas encerradas e recortes com cobertura acima de 90% contam como concluídos para planejamento. O percentual registrado permanece visível.'+
   (conjuntoError?' · '+conjuntoError:conjuntoRef?' · Conjunto vinculado pelo cadastro central de chaves.':' · Carregando referência de conjuntos…');
  sourcesNote.textContent=sgm?(sgmUpdatedAt?'SGM recebido em '+stamp(sgmUpdatedAt)+'. ':'SGM disponível. ')+
   'Cada faixa do vão conta uma vez no cadastro de rede.':
   'A carga diária do SGM ainda está pendente. O saldo usa '+(history?'a planilha VERA, incluindo OS_VERA, e ':'')+
    'as vistorias confirmadas no ARBORA. Confira o SGM antes de redistribuir uma vistoria.';
  summary(totals,int(result.complete),'Alimentadores inspecionados');
  summary(totals,int(result.pending),'Alimentadores a inspecionar');
  summary(totals,int(result.completeKeys),'Chaves inspecionadas');
  summary(totals,int(result.pendingKeys),'Chaves com saldo');
  summary(totals,percent(result.total.progress),'Avanço no recorte');
  const rows=result.feeders.map(row=>{
   const toggle=button('',()=>{
    if(expandedFeeders.has(row.feeder))expandedFeeders.delete(row.feeder);
    else expandedFeeders.add(row.feeder);
    paintDetail();
    paintManualSelection();
   });
   toggle.className='vera-feeder-toggle';
   function paintDetail(){
    const open=expandedFeeders.has(row.feeder);
    toggle.textContent=(open?'− ':'+ ')+row.feeder;
    toggle.setAttribute('aria-expanded',String(open));
    const parent=toggle.closest('tr');
    if(!parent)return;
    const detail=parent.nextElementSibling;
    detail.hidden=!open;
    if(!open||detail.cells[0].firstChild)return;
    const keys=manualByFeeder.get(row.feeder);
    const markAll=keys?manualCheckbox('Marcar todas as chaves com saldo de '+row.feeder,'manualFeeder',row.feeder,keys):null;
    const labels=['Chave','Árvores',...coverageLabels,'Confirmar inspeção manual','Mapa'];
    if(markAll)labels.unshift(markAll);
    table(detail.cells[0],labels,row.keys.map(item=>{
     const key=manualKey(row.feeder,item),eligible=eligibleManual.has(key);
     const cells=[item.block||'Sem chave',treeCounts?int(keyCountsCache.byKey.get(key)||0):'—',
      ...coverageCells(item),manualCell(row.feeder,item,eligible),
      button('Ver no mapa',()=>void showKey({...item,feeder:row.feeder},false,feederRanges,false))];
     if(markAll)cells.unshift(eligible?manualCheckbox('Marcar '+(item.block||'Sem chave')+' de '+row.feeder,'manualKey',key,[key]):'—');
     return cells;
    }),'');
   }
   return {row,toggle,paintDetail};
  });
  const count=row=>treeCounts?int(treeCounts.get(row.feeder)||0):'—';
  table(target,['Alimentador','Árvores no alimentador',...coverageLabels,'Mapa'],rows.map(({row,toggle})=>
   [toggle,count(row),...coverageCells(row),button('Ver no mapa',()=>void showKey(row,false,feederRanges,false))]),'Nenhum alimentador neste recorte.');
  for(const {toggle,paintDetail} of rows){
   const detail=el('tr'),cell=detail.insertCell();
   cell.colSpan=coverageLabels.length+2;
   cell.className='vera-feeder-keys';
   toggle.closest('tr').after(detail);
   paintDetail();
  }
  if(rows.length){
   const foot=target.querySelector('table').createTFoot().insertRow();
   const totalTrees=treeCounts?int(result.feeders.reduce((sum,row)=>sum+(treeCounts.get(row.feeder)||0),0)):'—';
   for(const value of ['Total do recorte',totalTrees,...coverageCells(result.total)])foot.insertCell().textContent=value;
  }
  paintManualSelection();
 }
 async function loadConjuntos(){
  if(conjuntoLoading||!window.CampoControl?.authorized())return;
  const current=generation;
  conjuntoLoading=true;
  try{
   const meta=await window.CampoControl.api('/api/central/meta');
   if(current!==generation)return;
   if(conjuntoRef&&conjuntoGeneration===meta.generation){conjuntoError='';return;}
   if(!meta.manifest?.chaves)throw Error('Cadastro central de chaves indisponível');
   const [keys,metadata]=await Promise.all([Central.rowsFromGeneration(meta,'chaves'),
    meta.manifest.resumo?Central.dataFromGeneration(meta,'resumo'):{}]);
   if(current!==generation)return;
   const names=metadata.conjuntos||{};
   conjuntoRef=CampoVeraFeederCoverage.electricalSetReference(keys,names,CycleConjuntos.indexReferences);
   conjuntoGeneration=meta.generation;
   conjuntoError='';
  }catch(e){
   if(current===generation)conjuntoError=conjuntoRef?'Mantido o último vínculo de conjuntos.':'Filtro de conjunto indisponível: '+e.message+'.';
  }finally{
   if(current===generation){conjuntoLoading=false;renderFeeders();}
  }
 }
 const percent=value=>value==null?'—':value.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:1});
 const lineSummary=row=>[km(row.total),km(row.done),km(row.pending),progressCell(row),int(row.spans-row.complete)];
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
  const cols=['Meta (km)','Coberto (km)','Falta (km)','Avanço','Vãos pendentes'];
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
 async function showKey(row,dispatch,coverage=ranges,pruningOverlay=true){
  const msg=get(pruningOverlay?'pendingMapStatus':'manualStatus'),token=++mapRequest;
  if(!park||!row.feeder||!coverage)return;
  msg.textContent=dispatch?'Carregando vãos pendentes…':'Carregando a cobertura no mapa…';
  try{
   const groups=new Set(row.groups),wanted=dispatch?core.pendingSpans(park,groups,coverage):new Map();
   if(!dispatch)for(const [i,id] of park.ids.entries()){
    if(groups.has(park.groupIds[i]))wanted.set(id,row.pending===0?[[0,CampoRoutes.FULL]]:coverage.get(id)||[]);
   }
   if(!wanted.size){msg.textContent='Sem vãos neste recorte.';return;}
   if(wanted.size>10000)throw Error('Selecione uma chave ou reduza o recorte para exibir até 10.000 vãos.');
   const result=await window.CampoControlMap.routeNetwork({feeders:[row.feeder],blocks:row.block?[row.block]:[],spanIds:[...wanted.keys()]});
   if(token!==mapRequest||!window.CampoControl.authorized())return;
   const spans=[],seen=new Set();
   for(const feature of result.features){
    try{
     const span=CampoRoutes.feature(feature);
     if(wanted.has(span.id)&&!seen.has(span.id)){spans.push(span);seen.add(span.id);}
    }catch{/* A geometria inválida segue no saldo, sem traçado. */}
   }
   if(!spans.length)throw Error('A rede instalada não retornou geometria para os vãos deste recorte.');
   if(dispatch){
    window.CampoRoutePlanner?.planOpportunity(spans);
   }else{
    const lines=CampoRoutes.mapLines(spans,wanted);
    if(pruningOverlay)await loadPruning();
    if(token!==mapRequest||!window.CampoControl.authorized())return;
    const points=pruningOverlay?pruningPoints('pendente','',row.feeder,row.block,true).filter(point=>point.lat!==null):[];
    window.CampoControlMap.inspectionPendencies(lines.pending,points,lines.confirmed);
   }
   const missing=wanted.size-spans.length;
   msg.textContent=int(spans.length)+(dispatch?' vãos pendentes encontrados.':' vãos exibidos. Verde: coberto. Vermelho: pendente.')+
    (missing?' '+int(missing)+' sem geometria neste recorte.':'');
  }catch(e){if(token===mapRequest)msg.textContent=e.message;}
 }
 function pruningPoints(state,query='',feeder='',block='',inspection=false){
  const groups=new Map(),scope=get(inspection?'opportunityScope':'pruningZone').value,period=options().period,today=localDay(),q=query.trim().toUpperCase();
  const municipality=inspection?get('municipality').value:'',sectionFilter=inspection?get('opportunitySection').value:'';
  const cityBlocks=municipality?new Set(park?.totals.filter(row=>row.municipality===municipality&&row.block)
   .map(row=>row.feeder+'\n'+row.block)):null;
  for(const row of pruning?.rows||[]){
   const [sourceId,f,b,section,zone,status,quantity,day,lat,lon,order]=row;
   const post=core.pruningPostId(sourceId);
   if(state!=='todos'&&status!==state||feeder&&f!==feeder||block&&b!==block||
    cityBlocks&&!cityBlocks.has(f+'\n'+b)||sectionFilter&&(sectionFilter==='12'?!['1','2'].includes(section):sectionFilter!==section)||
    state==='executada'&&(!day.startsWith(period)||day>today)||
    scope==='urban'&&zone!=='URBANO'||scope==='rural'&&zone!=='RURAL'||
    scope==='opportunity'&&!(['1','2'].includes(section)||section==='3'&&zone==='URBANO')||
    q&&![sourceId,post,b,f,order].some(v=>v.includes(q)))continue;
   const id=post?'226-'+post:sourceId;
   if(!groups.has(id))groups.set(id,{id,post,lat,lon,feeder:f,block:b,items:new Map(),expected:null});
   const point=groups.get(id);
   if(point.lat===null&&lat!==null)Object.assign(point,{lat,lon});
   const before=point.items.get(order);
   if(!before||day>before.day)point.items.set(order,{quantity,day,order});
   if(quantity!==null)point.expected=Math.max(point.expected??0,quantity);
  }
  return [...groups.values()].map(point=>{
   const comparison=core.pruningComparison(point.post,point.expected,conferidos()?.trees??null,mapped?.complete===true);
   const status=point.post?comparison.pointMapped===true?'Mapeado (100%)':
    comparison.pointMapped===false?'A mapear':'A verificar':'Sem ID de poste';
   const mappedLabel=comparison.mapped===null||comparison.pointMapped===null?'—':(mapped.complete?'':'≥ ')+comparison.mapped;
   return {...point,...comparison,status,mappedLabel,label:point.id+' · '+status+
    ' · MO '+(point.expected??'—')+' · Cadastradas '+mappedLabel+
    (comparison.difference>0&&comparison.pointMapped?' · Revisar '+comparison.difference:'')};
  }).sort((a,b)=>(b.difference??-1)-(a.difference??-1)||(b.expected??-1)-(a.expected??-1)||a.id.localeCompare(b.id));
 }
 const needsPruningReview=point=>point.pointMapped&&point.difference>0;
 const pickedPruning=()=>pruningVisible.filter(point=>needsPruningReview(point)&&selectedPruning.has(point.id));
 function paintPruningSelection(){
  const selected=pickedPruning();
  get('markPruning').disabled=!pruningVisible.some(needsPruningReview);
  get('clearPruning').disabled=!selectedPruning.size;
  get('reviewPruningMap').disabled=!selected.some(point=>point.lat!==null);
  get('reviewPruningCsv').disabled=!selected.length;
  get('pruningSelection').textContent=selected.length?int(selected.length)+' poste(s) selecionado(s) no filtro.':'';
 }
 let bridgeTimer=0;
 const notifyBridge=()=>{clearTimeout(bridgeTimer);bridgeTimer=setTimeout(()=>window.dispatchEvent(new Event('gestao-vera-data')),60);};
 function renderPruning(){
  notifyBridge();
  if(!get('pruningDetails').open)return;
  const state=get('pruningStatus').value,coverage=get('pruningCoverage').value;
  const points=pruningPoints(state,get('pruningSearch').value);
  const mappedPoints=points.filter(point=>point.pointMapped===true),unmapped=points.filter(point=>point.pointMapped===false);
  const review=points.filter(needsPruningReview),target=get('pruningTotals');
  target.replaceChildren();
  if(pruning){
   summary(target,int(points.length),'Pontos de referência MO');
   summary(target,mapped?int(mappedPoints.length):'—','Postes mapeados');
   summary(target,mapped?.complete?int(unmapped.length):'—','Postes a mapear');
   summary(target,mapped?.complete?int(review.length):'—','Postes com diferença para revisar');
  }
  pruningVisible=points.filter(point=>!coverage||(coverage==='mapped'?point.pointMapped===true:
   coverage==='unmapped'?point.pointMapped===false:needsPruningReview(point)));
  get('pruningMap').disabled=!pruningVisible.some(point=>point.lat!==null);
  get('pruningNote').textContent=pruningRequest&&!pruning?'Carregando histórico MO PODA…':pruningError||
   (pruning?'MO = maior QTD PODA informada por OS no poste. Cada cadastro ativo de árvore no poste conta uma vez.':'');
  if(pruning&&(mappedRequest&&!mapped||mappedError||mapped&&!mapped.complete)){
   get('pruningNote').textContent+=' '+(mappedError||(!mapped?'Conferindo os cadastros por ID do poste…':
    'A conferência está parcial porque o Drive não respondeu. As diferenças ficam em branco até a base completar.'));
  }
  pruningPage=pagination(pruningVisible.length,30,pruningPage,'previousPruningPage','nextPruningPage','pruningPage');
  table(get('pruningTable'),['Poste de referência','Alimentador','Chave','Mapeamento do ponto','Qtde MO','Árvores cadastradas','Diferença','OS · QTD PODA','Revisar'],
   pruningVisible.slice(pruningPage*30,(pruningPage+1)*30).map(point=>{
    const detail=el('details');detail.append(el('summary',int(point.items.size)+' OS'));
    for(const row of point.items.values())detail.append(el('p',[row.order,row.day&&dateBR(row.day),row.quantity??'—'].filter(value=>value!=='').join(' · ')));
    let mark='—';
    if(needsPruningReview(point)){
     mark=document.createElement('input');mark.type='checkbox';mark.checked=selectedPruning.has(point.id);
     mark.setAttribute('aria-label','Selecionar poste '+point.id+' para revisão');
     mark.onchange=()=>{if(mark.checked)selectedPruning.add(point.id);else selectedPruning.delete(point.id);paintPruningSelection();};
    }
    return [point.id,point.feeder||'—',point.block||'—',point.status,point.expected??'—',point.mappedLabel,point.difference??'—',detail,mark];
   }),pruningRequest?'Carregando…':'Nenhum ponto MO PODA no recorte.');
  paintPruningSelection();
 }
 function loadPruning(force=false){
  if(pruningRequest)return pruningRequest;
  if(pruning&&!force||!window.CampoControl?.authorized())return Promise.resolve();
  const current=generation;
  pruningError='';
  pruningRequest=(async()=>{
   try{
    const result=await window.CampoControl.api('/api/vera/progress?dataset=pruning');
    if(current===generation)pruning=result;
   }catch(e){if(current===generation)pruningError=e.message;}
   finally{if(current===generation){pruningRequest=null;renderPruning();}}
  })();
  renderPruning();
  return pruningRequest;
 }
 function loadPruningMapped(force=false){
  if(mappedRequest)return mappedRequest;
  if(mapped&&!force||!window.CampoControl?.authorized())return Promise.resolve();
  const current=generation;
  mappedError='';
  mappedRequest=(async()=>{
   try{
    const result=await window.CampoControl.api('/api/vera/progress?dataset=pruning-mapped');
    if(current===generation)mapped={trees:new Map(result.byPost),complete:result.complete===true};
   }catch(e){if(current===generation)mappedError='Conferência dos cadastros indisponível. '+e.message;}
   finally{if(current===generation){mappedRequest=null;renderPruning();}}
  })();
  renderPruning();
  return mappedRequest;
 }
 // Postes mapeados sem as prévias de Street View; refaz só quando a base ou o parque mudam.
 let semPrevia=null;
 function conferidos(){
  const R=window.CampoParqueRegistros,trees=window.CampoParque?.unifiedSnapshot?.()?.trees;
  if(!mapped||!R?.semPrevias||!trees?.length)return mapped;
  if(semPrevia?.mapped!==mapped||semPrevia.trees!==trees)semPrevia={mapped,trees,out:{...mapped,trees:R.semPrevias(mapped.trees,trees,core.pruningPostId)}};
  return semPrevia.out;
 }
 let lastCoverage=[];
 window.GestaoVeraBridge={get coverage(){return lastCoverage;},get pruning(){return pruning;},get mapped(){return conferidos();},get park(){return park;},pruningHistory:()=>loadPruning().then(()=>pruning),loadPruning:force=>{openPruning(force);},load:force=>load(force)};
 function openPruning(force=false){
  void loadPruning(force);
  void loadPruningMapped(force);
 }
 function downloadPruningDraft(){
  const selected=pickedPruning();
  if(!selected.length)return;
  const cell=value=>{
   let text=String(value??'');
   if(typeof value==='string'&&/^[=+@-]/.test(text))text="'"+text;
   return '"'+text.replaceAll('"','""')+'"';
  };
  const data=[['POSTE REFERÊNCIA','ALIMENTADOR','CHAVE','QTD MO','QTD CADASTRADA','QTD A REVISAR','LATITUDE POSTE','LONGITUDE POSTE'],
   ...selected.map(point=>[point.id,point.feeder,point.block,point.expected,point.mapped,point.difference,point.lat,point.lon])];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+data.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=el('a');link.href=url;link.download='arbora-revisao-mo-poda-'+localDay()+'.csv';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function render(){
  notifyBridge();
  const filter=options(),{field,period}=filter;
  get('monthLabel').hidden=field!=='day';
  get('yearLabel').hidden=field!=='month';
  renderPruning();
  renderFeeders();
  if(!ledger||!period)return;
  const today=localDay();
  renderPark(filter,today);
  renderOpportunity(filter.feeder);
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
  const years=[...new Set(history?.coverage.map(row=>row[0].slice(0,4)))].sort();
  const parts=[history?'Histórico VERA'+(years.length?' · '+years.join(', '):''):'Histórico VERA aguardando envio',
   sgm?'SGM · '+sgm.files.map(file=>file.name+' de '+stamp(file.modified)).join(' / ')+
    (sgmUpdatedAt?' · recebido '+stamp(sgmUpdatedAt):''):'SGM diário aguardando primeiro envio',
   dec?'DEC/FEC · ocorrências até '+dateBR(dec.lastDay)+
    ' · arquivo mais recente '+stamp(dec.files.map(file=>file.modified).reduce((latest,date)=>Date.parse(date)>Date.parse(latest)?date:latest))+
    (decUpdatedAt?' · recebido '+stamp(decUpdatedAt):''):
    'DEC/FEC diário aguardando primeiro envio'];
  get('status').textContent=requestError||parts.join(' · ');
 }
 async function load(force=false){
  if(!window.CampoControl?.authorized()||pending||(!force&&Date.now()-lastLoad<900000))return;
  const current=generation;
  pending=true;
  get('reload').disabled=true;
  try{
   const result=await window.CampoControl.api('/api/vera/progress');
   if(current!==generation)return;
   ({history,sgm,historyUpdatedAt,sgmUpdatedAt,dec,decUpdatedAt}=result);
   const known=new Map([...manual,...(result.manual||[])].map(record=>[record.id,record]));
   manual=[...known.values()];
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
   if(park)void loadConjuntos();
   if(get('pruningDetails').open)openPruning();
  }catch(error){if(current===generation)requestError=error.message+(historyUpdatedAt?' · Mantido o histórico anterior.':'');}
  finally{if(current===generation){pending=false;get('reload').disabled=false;status();}}
 }
 get('reload').onclick=()=>void load(true);
 for(const name of ['view','month','year','section','feeder'])get(name).addEventListener('change',render);
 for(const name of ['feederScope','feederYear','coverageFeeder','feederSection','feederStatus','feederPerimeter','feederKey','feederSet'])
  get(name).addEventListener('change',()=>{mapRequest++;selectedManual.clear();renderFeeders();});
 let renderedTreeCounts=null;
 window.addEventListener('campo-unified-data',()=>{
  const counts=window.CampoParque?.treeCounts?.();
  if(counts===renderedTreeCounts)return;
  renderedTreeCounts=counts;
  if(ledger&&park)renderFeeders();
 });
 get('feederKey').addEventListener('focus',fillFeederKeys);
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
 get('pruningDetails').addEventListener('toggle',()=>{if(get('pruningDetails').open)openPruning();});
 for(const name of ['pruningStatus','pruningCoverage','pruningZone','pruningSearch'])get(name).addEventListener(name==='pruningSearch'?'input':'change',()=>{pruningPage=0;renderPruning();});
 get('previousPruningPage').onclick=()=>{pruningPage--;renderPruning();};
 get('nextPruningPage').onclick=()=>{pruningPage++;renderPruning();};
 get('pruningMap').onclick=()=>window.CampoControlMap.inspectionPendencies([],pruningVisible.filter(point=>point.lat!==null));
 get('pruningReload').onclick=()=>openPruning(true);
 get('markPruning').onclick=()=>{for(const point of pruningVisible.filter(needsPruningReview))selectedPruning.add(point.id);renderPruning();};
 get('clearPruning').onclick=()=>{selectedPruning.clear();renderPruning();};
 get('reviewPruningMap').onclick=()=>window.CampoControlMap.inspectionPendencies([],pickedPruning().filter(point=>point.lat!==null));
 get('reviewPruningCsv').onclick=downloadPruningDraft;
 for(const [id,url,label] of [
  ['file','/api/vera/progress','o histórico VERA'],
  ['sgmFile','/api/vera/progress?dataset=sgm','a base SGM'],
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
    if(id==='pruningFile')await loadPruning(true);
    await load(true);
   }catch(error){get('status').textContent=error.message;}
   finally{input.value='';input.disabled=false;}
  });
 }
 window.addEventListener('campo-control-logout',()=>{
  generation++;lastLoad=0;pending=false;requestError='';
  history=sgm=historyUpdatedAt=sgmUpdatedAt=null;snapshot={};ledger=selection=null;
  manual=[];manualJob=keyCountsCache=null;get('manualStatus').textContent='';
  selectedManual.clear();eligibleManual.clear();manualByFeeder.clear();paintManualSelection();
  if(get('manualDialog').open)get('manualDialog').close();
  park=parkUpdatedAt=parkSource=covered=feederCovered=dec=decUpdatedAt=null;parkAt=feederAt=parkError='';
  pruning=mapped=pruningRequest=mappedRequest=null;pruningError=mappedError='';
  selectedPruning.clear();pruningVisible=[];keyPage=pruningPage=0;ranges=feederRanges=null;mapRequest++;
  for(const name of ['annual','annualNote','periods','routeNote','treeNote','feeders','spans','orders','totals','status','park','parkNote','opportunitySummary','pendingCities','pendingKeys','pruningTable','pendingMapStatus','pruningNote','pruningTotals','pruningSelection'])get(name).replaceChildren();
  get('feeder').replaceChildren(new Option('Todos',''));
  get('coverageFeeder').replaceChildren(new Option('Todos',''));
  get('feederYear').replaceChildren(new Option('Todos os anos até hoje',''));
  conjuntoRef=conjuntoGeneration=feederKeySignature=feederSetSignature=null;conjuntoLoading=false;conjuntoError='';
  expandedFeeders.clear();
  for(const name of ['feederCoverage','feederCoverageTotals','feederCoverageNote','feederSourcesNote','feederKeyList'])get(name).replaceChildren();
  get('feederKey').value='';
  get('feederSet').replaceChildren(new Option('Todos',''));
  get('feederSet').disabled=true;
  get('reload').disabled=false;
  window.CampoCoverageProjection?.clear();
 });
 function openHistoryLink(){
  if(location.hash!=='#moPodaHistorico')return;
  get('pruningDetails').open=true;
  openPruning();
  requestAnimationFrame(()=>get('pruningDetails').scrollIntoView({block:'start'}));
 }
 window.addEventListener('hashchange',openHistoryLink);
 const workspace=document.getElementById('workspace');
 if(workspace)new MutationObserver(()=>{
  if(!workspace.hidden&&get('pruningDetails').open)openPruning();
 }).observe(workspace,{attributes:true,attributeFilter:['hidden']});
 openHistoryLink();
 window.CampoVeraDashboard={load,updateRoutes(state){snapshot=state;rebuild();void load();}};
})();
