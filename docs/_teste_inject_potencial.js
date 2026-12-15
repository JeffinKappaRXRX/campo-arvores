(async()=>{
document.getElementById('potencialMO')?.remove();
const api=window.CampoControl.api;
const [pr,mp,pk]=await Promise.all([api('/api/vera/progress?dataset=pruning'),api('/api/vera/progress?dataset=pruning-mapped'),api('/api/vera/progress?dataset=park')]);
const B={pruning:pr,mapped:{trees:new Map(mp.byPost),complete:mp.complete===true},park:CampoVeraProgress.parkCatalogue(pk)};
window.GestaoVeraBridge={get pruning(){return B.pruning},get mapped(){return B.mapped},get park(){return B.park},loadPruning(){}};
// Potencial dos pontos MO PODA ainda não mapeados no VERA e plano dos motoqueiros (cálculo puro, sem DOM).
// Um ponto = um poste de referência das OS de poda. Enquanto o VERA/ÁRBORA não cadastra árvore nesse poste,
// o MO (maior QTD PODA informada por OS) conta como potencial. Quando aparece cadastro, o ponto sai do potencial.
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./coverage-projection-core.js'):root.CampoCoverageProjectionCore);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CampoPotencialMO=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(Coverage){
 'use strict';
 const DAY=/^20\d\d-\d\d-\d\d$/;
 const upper=value=>String(value??'').trim().toUpperCase();
 // Tabela de uso mútuo (US por item); o valor da US é editável na tela.
 const ITENS=[
  {id:'levantamento',nome:'Levantamento de uso mútuo por poste',us:0.53},
  {id:'relatorio',nome:'Relatório para regularização de uso mútuo por poste',us:0.67},
  {id:'fiscalizacao',nome:'Fiscalização de projetos de uso mútuo por ponto',us:0.31},
  {id:'regularizacao',nome:'Regularização de uso mútuo por poste',us:5.07}
 ];
 const VALOR_US=81.15;
 function postId(value){
  const digits=String(value??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'');
  return /^\d{1,20}$/.test(digits)?digits.replace(/^0+/,''):'';
 }
 // Município de cada (alimentador, chave) pelo cadastro de vãos: fica o município com mais metros de rede.
 function blockMunicipalities(totals=[]){
  // Chave: município com mais rede na chave. Alimentador (reserva para chave fora do cadastro): município com mais rede no alimentador.
  const best=new Map(),feeders=new Map();
  for(const row of totals){
   if(!row.municipality)continue;
   if(row.block){
    const key=upper(row.feeder)+'\n'+upper(row.block),old=best.get(key);
    if(!old||row.total>old.total)best.set(key,{municipality:row.municipality,total:row.total});
   }
   const feeder=upper(row.feeder);
   if(!feeders.has(feeder))feeders.set(feeder,new Map());
   const towns=feeders.get(feeder);towns.set(row.municipality,(towns.get(row.municipality)||0)+row.total);
  }
  const out=new Map([...best].map(([key,value])=>[key,value.municipality]));
  for(const [feeder,towns] of feeders)out.set(feeder+'\n*',[...towns].sort((a,b)=>b[1]-a[1])[0][0]);
  return out;
 }
 // rows: [sourceId, alimentador, chave, trecho, zona, situação, quantidade, dia, lat, lon, OS]
 function points(rows=[],trees=null,complete=false,municipalities=new Map()){
  const groups=new Map();
  for(const row of rows){
   const [sourceId,feeder,block,section,zone,status,quantity,day,lat,lon,order]=row;
   const post=postId(sourceId),id=post?'226-'+post:String(sourceId??'').trim();
   if(!id)continue;
   if(!groups.has(id))groups.set(id,{id,post,feeder:upper(feeder),block:upper(block),section:String(section??''),zone:upper(zone),
    lat:Number.isFinite(lat)?lat:null,lon:Number.isFinite(lon)?lon:null,expected:null,orders:new Map(),pending:false,lastDay:''});
   const point=groups.get(id);
   if(point.lat===null&&Number.isFinite(lat))Object.assign(point,{lat,lon});
   if(Number.isFinite(quantity)&&quantity>0)point.expected=Math.max(point.expected??0,quantity);
   if(status==='pendente')point.pending=true;
   if(DAY.test(day||'')&&day>point.lastDay)point.lastDay=day;
   const before=point.orders.get(order);
   if(!before||String(day)>String(before.day))point.orders.set(order,{order,day,quantity,status});
  }
  const out=[];
  for(const point of groups.values()){
   const mapped=point.post&&trees?trees.get(point.post)||0:null;
   const state=!point.post?'sem_id':mapped>0?'mapeado':mapped===0&&complete?'a_mapear':'verificar';
   const municipality=municipalities.get(point.feeder+'\n'+point.block)||municipalities.get(point.feeder+'\n*')||'';
   out.push({...point,mapped,state,municipality,pole:municipality&&Coverage?Coverage.poleFor(municipality):'',mo:point.expected??1});
  }
  return out;
 }
 function filter(list,{poles=[],municipalities=[],zone='',sections=[],os=''}={}){
  const P=new Set(poles.map(upper)),M=new Set(municipalities.map(upper)),S=new Set(sections.map(String));
  return list.filter(point=>(!P.size||P.has(upper(point.pole)))&&(!M.size||M.has(upper(point.municipality)))&&
   (!zone||point.zone===zone)&&(!S.size||S.has(point.section))&&(!os||os==='pendente'&&point.pending||os==='executada'&&!point.pending));
 }
 function workdays(start,end,perWeek=5){
  if(!DAY.test(start||'')||!DAY.test(end||'')||end<start)return 0;
  const date=new Date(start+'T12:00:00Z'),last=new Date(end+'T12:00:00Z');let count=0,guard=0;
  while(date<=last&&guard++<3000){const day=date.getUTCDay();if(perWeek>=7||perWeek===6&&day!==0||perWeek<=5&&day!==0&&day!==6)count++;date.setUTCDate(date.getUTCDate()+1);}
  return count;
 }
 function months(start,end){
  if(!DAY.test(start||'')||!DAY.test(end||'')||end<start)return 0;
  const a=new Date(start+'T12:00:00Z'),b=new Date(end+'T12:00:00Z');b.setUTCDate(b.getUTCDate()+1);
  return Math.round(((b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth()+(b.getUTCDate()-a.getUTCDate())/30)*100)/100;
 }
 // Ritmo real: postes distintos com cadastro por dia trabalhado, por pessoa (registros do campo: actor, pole, createdAt).
 function rhythm(records=[],actors=[],dayOf=value=>String(value).slice(0,10)){
  const wanted=new Set(actors.map(upper)),people=new Map();
  for(const record of records){
   const actor=String(record.actor||'').trim(),pole=postId(record.pole);
   if(!actor||!pole||wanted.size&&!wanted.has(upper(actor)))continue;
   const day=dayOf(record.createdAt);
   if(!DAY.test(day))continue;
   if(!people.has(actor))people.set(actor,new Map());
   const days=people.get(actor);
   if(!days.has(day))days.set(day,new Set());
   days.get(day).add(pole);
  }
  const rows=[...people].map(([name,days])=>{
   const poles=[...days.values()].reduce((sum,set)=>sum+set.size,0);
   return {name,days:days.size,poles,perDay:days.size?poles/days.size:0};
  }).sort((a,b)=>b.poles-a.poles);
  const active=rows.filter(row=>row.days>0);
  return {rows,perDay:active.length?active.reduce((sum,row)=>sum+row.perDay,0)/active.length:0};
 }
 // Plano: preenche a capacidade (pontos) por chave ou por ponto, do maior MO para o menor.
 function plan(list,capacity,order='chave'){
  const todo=list.filter(point=>point.state==='a_mapear');
  const covered=new Set();let left=Math.max(0,Math.floor(capacity||0));
  if(order==='ponto'){
   for(const point of [...todo].sort((a,b)=>b.mo-a.mo||a.id.localeCompare(b.id))){if(left<=0)break;covered.add(point.id);left--;}
  }else{
   const blocks=new Map();
   for(const point of todo){const key=point.feeder+'\n'+point.block;if(!blocks.has(key))blocks.set(key,{mo:0,points:[]});const block=blocks.get(key);block.mo+=point.mo;block.points.push(point);}
   for(const block of [...blocks.values()].sort((a,b)=>b.mo/b.points.length-a.mo/a.points.length||b.mo-a.mo)){
    if(left<=0)break;
    for(const point of block.points.sort((a,b)=>b.mo-a.mo)){if(left<=0)break;covered.add(point.id);left--;}
   }
  }
  return covered;
 }
 function sum(list,covered){
  const out={points:0,mo:0,todo:0,todoMo:0,mapped:0,mappedMo:0,check:0,noId:0,covered:0,coveredMo:0};
  for(const point of list){
   out.points++;out.mo+=point.mo;
   if(point.state==='a_mapear'){out.todo++;out.todoMo+=point.mo;if(covered?.has(point.id)){out.covered++;out.coveredMo+=point.mo;}}
   else if(point.state==='mapeado'){out.mapped++;out.mappedMo+=point.mo;}
   else if(point.state==='verificar')out.check++;
   else out.noId++;
  }
  out.left=out.todo-out.covered;out.leftMo=out.todoMo-out.coveredMo;
  return out;
 }
 // Agrupa em polo → município → alimentador/chave para a tabela que abre por clique.
 function tree(list,covered){
  const poles=new Map();
  for(const point of list){
   const pole=point.pole||'Sem polo',town=point.municipality||'Sem município',key=point.feeder+' / '+(point.block||'sem chave');
   if(!poles.has(pole))poles.set(pole,{name:pole,items:[],children:new Map()});
   const p=poles.get(pole);p.items.push(point);
   if(!p.children.has(town))p.children.set(town,{name:town,items:[],children:new Map()});
   const t=p.children.get(town);t.items.push(point);
   if(!t.children.has(key))t.children.set(key,{name:key,items:[]});
   t.children.get(key).items.push(point);
  }
  const finish=node=>({name:node.name,items:node.items,total:sum(node.items,covered),
   children:node.children?[...node.children.values()].map(finish).sort((a,b)=>b.total.todoMo-a.total.todoMo||a.name.localeCompare(b.name,'pt-BR')):null});
  return [...poles.values()].map(finish).sort((a,b)=>b.total.todoMo-a.total.todoMo);
 }
 function money({motoqueiros=2,mensal=24000,start,end}){
  const m=months(start,end);
  return {months:m,total:motoqueiros*mensal*m};
 }
 return {ITENS,VALOR_US,postId,blockMunicipalities,points,filter,workdays,months,rhythm,plan,sum,tree,money};
});

'use strict';
// Tela "Potencial MO PODA × motoqueiros": pontos de poda (OS) ainda sem árvore cadastrada no VERA/ÁRBORA,
// quanto isso vale pela tabela de uso mútuo e quanto os motoqueiros cobrem no período contratado.
(()=>{
 const C=window.CampoPotencialMO,$=id=>document.getElementById(id);
 if(!C||typeof GestaoMulti==='undefined')return;
 const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const num=(value,digits=0)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value||0);
 const brl=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(value||0);
 const brl2=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:2}).format(value||0);
 const pct=(a,b)=>b?num(100*a/b,1)+'%':'—';
 const localDay=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco'}).format(value?new Date(value):new Date());
 const nextYear=Number(localDay().slice(0,4))+(Number(localDay().slice(5,7))>=2?1:0);
 const KEY='arbora.potencial.mo';
 const panel=document.createElement('article');panel.id='potencialMO';panel.className='panel coverage-projection potencial-mo';
 panel.innerHTML=`
 <div class="panel-head"><div><span class="eyebrow">POTENCIAL MO PODA · MOTOQUEIROS</span><h3>Pontos de poda que ainda faltam mapear</h3></div><span id="pmoUpdated" class="small">Aguardando dados</span></div>
 <p class="small">Cada ponto é um poste de referência das OS de poda (MO = maior QTD PODA informada nas OS do poste). Enquanto não há árvore cadastrada no poste pelo VERA ou pelo ÁRBORA, o MO conta como potencial; quando aparece cadastro, o ponto sai da conta. O valor usa a tabela de uso mútuo (US × valor da US).</p>
 <div class="coverage-filters">
  <label>Polo<select id="pmoPole"></select></label>
  <label>Município<select id="pmoTown"></select></label>
  <label>Trechos<select id="pmoSection"></select></label>
  <label>Zona<select id="pmoZone"><option value="">Urbana e rural</option><option value="URBANO">Urbana</option><option value="RURAL">Rural</option></select></label>
  <label>OS de poda<select id="pmoOs"><option value="">Todas</option><option value="pendente">Com OS pendente</option><option value="executada">Só executadas</option></select></label>
 </div>
 <h4>Plano dos motoqueiros</h4>
 <div class="coverage-filters">
  <label>Motoqueiros (ritmo real)<select id="pmoPeople"></select></label>
  <label>Quantidade de motoqueiros<input id="pmoCount" type="number" min="1" max="20" step="1" value="2"></label>
  <label>Base do ritmo<select id="pmoMode"><option value="real">Ritmo real no ÁRBORA</option><option value="meta">Meta que eu defino</option></select></label>
  <label>Meta · pontos por dia por motoqueiro<input id="pmoGoal" type="number" min="1" max="400" step="1" value="20"></label>
  <label>Início<input id="pmoStart" type="date" value="${nextYear}-02-01"></label>
  <label>Fim<input id="pmoEnd" type="date" value="${nextYear}-05-31"></label>
  <label>Dias de trabalho por semana<select id="pmoWeek"><option value="5">5 · segunda a sexta</option><option value="6">6 · segunda a sábado</option></select></label>
  <label>Pagamento por motoqueiro / mês (R$)<input id="pmoMonthly" type="number" min="0" step="100" value="24000"></label>
  <label>Item de uso mútuo<select id="pmoItem">${C.ITENS.map(item=>`<option value="${item.id}">${esc(item.nome)} · ${String(item.us).replace('.',',')} US</option>`).join('')}</select></label>
  <label>US do item<input id="pmoUs" type="number" min="0" step="0.01"></label>
  <label>Valor da US (R$)<input id="pmoUsValue" type="number" min="0" step="0.01" value="${C.VALOR_US}"></label>
  <label>Ordem de cobertura<select id="pmoOrder"><option value="chave">Chave inteira, maior MO por ponto primeiro</option><option value="ponto">Ponto a ponto, maior MO primeiro</option></select></label>
 </div>
 <div id="pmoSummary" class="coverage-summary"></div>
 <div id="pmoRhythm" class="table-wrap"></div>
 <p class="small">Clique em um polo para abrir os municípios, num município para abrir as chaves e numa chave para ver os postes. "Ver no mapa" mostra os pontos do recorte: verde = dentro do plano, vermelho = fica para depois.</p>
 <div class="vera-progress-actions"><button type="button" id="pmoMap">Ver no mapa os pontos do recorte</button><button type="button" id="pmoCsv">Baixar planilha (CSV)</button><button type="button" id="pmoReload">Atualizar dados</button></div>
 <div id="pmoTree" class="table-wrap pmo-tree"></div>
 <p id="pmoNote" class="small" role="status"></p>`;
 ($('coverageProjection')||$('routeKpis')||$('veraProgress')).after(panel);
 const style=document.createElement('style');style.textContent=`
 .potencial-mo h4{margin:18px 0 8px}
 .potencial-mo .coverage-summary{grid-template-columns:repeat(4,minmax(0,1fr))}
 .potencial-mo .coverage-summary>div:last-child{background:var(--soft);color:inherit;border-color:var(--line)}
 .potencial-mo .coverage-summary>div.destaque{background:var(--green);color:#fff;border-color:var(--green)}
 .potencial-mo .coverage-summary>div.destaque span{color:#d2e7da}
 .pmo-tree{max-height:620px!important}
 .pmo-tree tr.pmo-n0{font-weight:650}.pmo-tree tr.pmo-n1 td:first-child{padding-left:22px}.pmo-tree tr.pmo-n2 td:first-child{padding-left:40px}.pmo-tree tr.pmo-n3 td:first-child{padding-left:58px;font-weight:400}
 .pmo-tree tr[data-open]{cursor:pointer}.pmo-tree tr[data-open] td:first-child::before{content:'▸ ';color:var(--muted)}.pmo-tree tr[data-open="1"] td:first-child::before{content:'▾ '}
 .pmo-bar{display:inline-block;height:7px;border-radius:4px;background:var(--green);vertical-align:middle;margin-right:6px}
 @media(max-width:900px){.potencial-mo .coverage-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
 document.head.append(style);
 const pole=GestaoMulti.mount($('pmoPole'),'Polo','Todos os polos');
 const town=GestaoMulti.mount($('pmoTown'),'Município','Todos os municípios');
 const section=GestaoMulti.mount($('pmoSection'),'Trechos','Todos os trechos');
 const people=GestaoMulti.mount($('pmoPeople'),'Motoqueiros (ritmo real)','Todos que cadastraram');
 const picked=select=>[...$(select).selectedOptions].map(option=>option.value).filter(Boolean);
 const stored=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch{return {};}})();
 const fields=['pmoZone','pmoOs','pmoCount','pmoMode','pmoGoal','pmoStart','pmoEnd','pmoWeek','pmoMonthly','pmoItem','pmoUs','pmoUsValue','pmoOrder'];
 for(const id of fields)if(stored[id]!=null)$(id).value=stored[id];
 if(stored.pmoUs==null)$('pmoUs').value=C.ITENS.find(item=>item.id===$('pmoItem').value).us;
 let chosen={poles:stored.poles||[],towns:stored.towns||[],sections:stored.sections||[],people:stored.people||null};
 function persist(){const data={poles:picked('pmoPole'),towns:picked('pmoTown'),sections:picked('pmoSection'),people:picked('pmoPeople')};for(const id of fields)data[id]=$(id).value;try{localStorage.setItem(KEY,JSON.stringify(data));}catch{}}
 let live=null,liveError='',liveRequest=null,allPoints=null,signature='',open=new Set(),view=null;
 const bridge=()=>window.GestaoVeraBridge;
 function loadLive(force=false){
  if(liveRequest||live&&!force||!window.CampoControl?.authorized())return liveRequest;
  liveError='';
  liveRequest=window.CampoControl.api('/api/vera/live').then(result=>{live=result.records||[];}).catch(error=>{liveError=error.message;}).finally(()=>{liveRequest=null;render();});
  return liveRequest;
 }
 function ensure(force=false){
  const b=bridge();if(!b||!window.CampoControl?.authorized())return;
  b.loadPruning(force);void loadLive(force);
 }
 function buildPoints(){
  const b=bridge();if(!b)return null;
  const pruning=b.pruning,mapped=b.mapped,park=b.park;
  if(!pruning||!mapped)return null;
  const sig=[pruning.rows?.length,mapped.trees?.size,mapped.complete,park?.totals?.length].join('|');
  if(sig!==signature){signature=sig;allPoints=C.points(pruning.rows||[],mapped.trees,mapped.complete,C.blockMunicipalities(park?.totals||[]));}
  return allPoints;
 }
 function options(list){
  const poles=[...new Set(list.map(point=>point.pole).filter(Boolean))].sort();
  const keepPoles=picked('pmoPole').length?picked('pmoPole'):chosen.poles.filter(value=>poles.includes(value));
  pole.set(poles.map(value=>[value,value]),keepPoles);
  const towns=[...new Set(list.filter(point=>!keepPoles.length||keepPoles.includes(point.pole)).map(point=>point.municipality).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const keepTowns=(picked('pmoTown').length?picked('pmoTown'):chosen.towns).filter(value=>towns.includes(value));
  town.set(towns.map(value=>[value,value]),keepTowns);
  section.set([['1','T1'],['2','T2'],['3','T3']],picked('pmoSection').length?picked('pmoSection'):chosen.sections);
  const actors=[...new Set((live||[]).map(record=>String(record.actor||'').trim()).filter(name=>name&&!/^(administrador|levantamento)/i.test(name)))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  let keepPeople=picked('pmoPeople');
  if(!keepPeople.length)keepPeople=(chosen.people||actors.filter(name=>/LUCIVALDO|HERLEN/i.test(name))).filter(name=>actors.includes(name));
  people.set(actors.map(value=>[value,value]),keepPeople);
  chosen={poles:[],towns:[],sections:[],people:actors.length?[]:chosen.people};
 }
 function tile(label,value,note='',highlight=false){return `<div${highlight?' class="destaque"':''}><span>${esc(label)}</span><strong>${value}</strong>${note?`<span>${note}</span>`:''}</div>`;}
 function render(){
  if(!window.CampoControl?.authorized()){$('pmoNote').textContent='Entre como administrador para ver o potencial.';return;}
  const list=buildPoints();
  if(!list){$('pmoNote').textContent=liveError||'Carregando pontos MO PODA e cadastros do VERA…';ensure();return;}
  if(!live&&!liveError)void loadLive();
  options(list);
  const filtered=C.filter(list,{poles:picked('pmoPole'),municipalities:picked('pmoTown'),sections:picked('pmoSection'),zone:$('pmoZone').value,os:$('pmoOs').value});
  const start=$('pmoStart').value,end=$('pmoEnd').value,week=Number($('pmoWeek').value),count=Math.max(1,Number($('pmoCount').value)||1);
  const dayOf=value=>localDay(value);
  const rhythm=C.rhythm(live||[],picked('pmoPeople'),dayOf);
  const perDay=$('pmoMode').value==='meta'?Math.max(0,Number($('pmoGoal').value)||0):rhythm.perDay;
  const days=C.workdays(start,end,week),capacity=Math.floor(perDay*count*days);
  const covered=C.plan(filtered,capacity,$('pmoOrder').value),total=C.sum(filtered,covered);
  const us=Number($('pmoUs').value)||0,usValue=Number($('pmoUsValue').value)||0,price=us*usValue;
  const pay=C.money({motoqueiros:count,mensal:Number($('pmoMonthly').value)||0,start,end});
  const costPoint=total.covered?pay.total/total.covered:0;
  $('pmoSummary').innerHTML=[
   tile('Pontos MO PODA no recorte',num(total.points),`${num(total.mapped)} já mapeados · ${num(total.check)} a verificar · ${num(total.noId)} sem ID`),
   tile('Pontos a mapear (potencial)',num(total.todo),`MO potencial ${num(total.todoMo)} · ${pct(total.todo,total.points)} dos pontos`,true),
   tile('Valor do potencial',brl(total.todo*price),`${num(total.todo)} pontos × ${brl2(price)} (${String(us).replace('.',',')} US × ${brl2(usValue)})`),
   tile('MO que já saiu da conta',num(total.mappedMo),`${num(total.mapped)} postes com árvore cadastrada`),
   tile(`Capacidade ${start.slice(8,10)}/${start.slice(5,7)} a ${end.slice(8,10)}/${end.slice(5,7)}`,num(capacity)+' pontos',`${num(count)} × ${num(perDay,1)} pontos/dia × ${num(days)} dias úteis`),
   tile('Cobertura do plano',num(total.covered)+' pontos',`${pct(total.covered,total.todo)} do potencial · MO ${num(total.coveredMo)} · ${brl(total.covered*price)}`,true),
   tile('O que vai faltar',num(total.left)+' pontos',`MO ${num(total.leftMo)} · ${brl(total.left*price)}`),
   tile('Pagamento dos motoqueiros',brl(pay.total),`${num(count)} × ${brl(Number($('pmoMonthly').value)||0)} × ${num(pay.months,pay.months%1?1:0)} meses · ${total.covered?brl2(costPoint)+' por ponto coberto':'sem pontos cobertos'}${price?' · empata com '+num(Math.ceil(pay.total/price))+' pontos de uso mútuo':''}`)
  ].join('');
  $('pmoRhythm').innerHTML=rhythm.rows.length?'<table><thead><tr><th>Motoqueiro</th><th>Dias com cadastro</th><th>Postes com árvore cadastrada</th><th>Postes por dia</th></tr></thead><tbody>'+rhythm.rows.map(row=>`<tr><td>${esc(row.name)}</td><td>${num(row.days)}</td><td>${num(row.poles)}</td><td>${num(row.perDay,1)}</td></tr>`).join('')+`<tr><td><strong>Média por motoqueiro</strong></td><td></td><td></td><td><strong>${num(rhythm.perDay,1)}</strong></td></tr></tbody></table>`:
   `<p class="small">${liveRequest?'Carregando o ritmo dos motoqueiros…':liveError||'Sem cadastros no campo para os motoqueiros marcados; use a meta.'}</p>`;
  view={filtered,covered,price};
  paintTree();
  const b=bridge();
  $('pmoUpdated').textContent=b?.pruning?.file?.name?('Base MO PODA: '+b.pruning.file.name+(b.pruning.file.modified?' · '+new Date(b.pruning.file.modified).toLocaleDateString('pt-BR'):'')):'';
  $('pmoNote').textContent=(rhythm.rows.length&&$('pmoMode').value==='real'?'Ritmo real = postes distintos com árvore cadastrada por dia trabalhado, média dos motoqueiros marcados. Ponto visitado sem árvore não gera cadastro, então o ritmo real tende a ser conservador. ':'')+
   (total.check?num(total.check)+' pontos estão "a verificar" porque a conferência dos cadastros não veio completa. ':'')+'Polo e município vêm da chave no cadastro de vãos; chave fora do cadastro usa o município principal do alimentador.';
  persist();
 }
 function row(level,node,path,price,canOpen){
  const t=node.total,width=t.todo?Math.max(2,Math.round(60*t.covered/t.todo)):0;
  return `<tr class="pmo-n${level}"${canOpen?` data-open="${open.has(path)?1:0}" data-path="${esc(path)}"`:''}><td>${esc(node.name)}</td><td>${num(t.points)}</td><td>${num(t.mapped)}</td><td>${num(t.todo)}</td><td>${num(t.todoMo)}</td><td>${brl(t.todo*price)}</td><td><span class="pmo-bar" style="width:${width}px"></span>${num(t.covered)} (${pct(t.covered,t.todo)})</td><td>${num(t.left)}</td><td>${brl(t.left*price)}</td></tr>`;
 }
 function paintTree(){
  if(!view)return;
  const {filtered,covered,price}=view,poles=C.tree(filtered,covered),html=[];
  for(const p of poles){
   const pp='p:'+p.name;html.push(row(0,p,pp,price,true));
   if(!open.has(pp))continue;
   for(const t of p.children){
    const tp=pp+'|t:'+t.name;html.push(row(1,t,tp,price,true));
    if(!open.has(tp))continue;
    for(const k of t.children.slice(0,400)){
     const kp=tp+'|k:'+k.name;html.push(row(2,k,kp,price,true));
     if(!open.has(kp))continue;
     for(const point of k.items.slice().sort((a,b)=>b.mo-a.mo).slice(0,300)){
      const state=point.state==='a_mapear'?(covered.has(point.id)?'No plano':'Fica para depois'):point.state==='mapeado'?`Mapeado (${point.mapped} árv.)`:point.state==='verificar'?'A verificar':'Sem ID';
      html.push(`<tr class="pmo-n3"><td>${esc(point.id)}</td><td colspan="2">${esc(state)}</td><td>${point.state==='a_mapear'?1:0}</td><td>${num(point.mo)}</td><td>${point.state==='a_mapear'?brl(price):'—'}</td><td colspan="3">${esc([...point.orders.values()].map(o=>o.order+(o.day?' · '+o.day.split('-').reverse().join('/'):'')+(o.quantity!=null?' · QTD '+o.quantity:'')).join(' | '))}</td></tr>`);
     }
    }
   }
  }
  $('pmoTree').innerHTML=html.length?'<table><thead><tr><th>Polo / município / chave / poste</th><th>Pontos MO</th><th>Já mapeados</th><th>A mapear</th><th>MO potencial</th><th>Valor potencial</th><th>Cobre no plano</th><th>Falta</th><th>Valor que falta</th></tr></thead><tbody>'+html.join('')+'</tbody></table>':'<p class="small">Nenhum ponto MO PODA no recorte.</p>';
 }
 $('pmoTree').addEventListener('click',event=>{const tr=event.target.closest('tr[data-path]');if(!tr)return;const path=tr.dataset.path;if(open.has(path))open.delete(path);else open.add(path);paintTree();});
 $('pmoItem').addEventListener('change',()=>{$('pmoUs').value=C.ITENS.find(item=>item.id===$('pmoItem').value)?.us??0;render();});
 panel.addEventListener('change',event=>{if(event.target.id!=='pmoItem')render();});
 panel.addEventListener('input',event=>{if(event.target.type==='number'){clearTimeout(panel._t);panel._t=setTimeout(render,300);}});
 $('pmoReload').onclick=()=>{signature='';live=null;ensure(true);};
 $('pmoMap').onclick=()=>{
  if(!view||!window.CampoControlMap)return;
  const pts=view.filtered.filter(point=>point.state==='a_mapear'&&point.lat!==null).slice(0,6000).map(point=>({lat:point.lat,lon:point.lon,
   pointMapped:view.covered.has(point.id)?true:false,difference:0,label:point.id+' · MO '+point.mo+' · '+(view.covered.has(point.id)?'no plano':'fica para depois')+' · '+point.feeder+' / '+point.block}));
  window.CampoControlMap.inspectionPendencies([],pts);
 };
 $('pmoCsv').onclick=()=>{
  if(!view)return;
  const cell=value=>{let text=String(value??'');if(typeof value==='string'&&/^[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
  const data=[['POSTE','POLO','MUNICÍPIO','ALIMENTADOR','CHAVE','TRECHO','ZONA','SITUAÇÃO','ÁRVORES CADASTRADAS','MO','NO PLANO','VALOR USO MÚTUO','LATITUDE','LONGITUDE','OS']];
  for(const p of view.filtered)data.push([p.id,p.pole,p.municipality,p.feeder,p.block,p.section,p.zone,p.state,p.mapped??'',p.mo,view.covered.has(p.id)?'SIM':'NÃO',p.state==='a_mapear'?view.price.toFixed(2).replace('.',','):'',p.lat??'',p.lon??'',[...p.orders.keys()].join(' | ')]);
  const url=URL.createObjectURL(new Blob(['﻿'+data.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='arbora-potencial-mo-poda-'+localDay()+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 window.addEventListener('gestao-vera-data',()=>render());
 window.addEventListener('campo-control-logout',()=>{live=null;allPoints=null;signature='';view=null;$('pmoTree').innerHTML='';$('pmoSummary').innerHTML='';});
 const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){ensure();render();}},{rootMargin:'300px'});
 observer.observe(panel);
})();

setTimeout(()=>window.dispatchEvent(new Event('gestao-vera-data')),200);
return 'ok';})()