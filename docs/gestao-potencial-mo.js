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
 const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco'}),dayCache=new Map();
 // Cada data é convertida uma vez: são milhares de cadastros a cada atualização.
 const localDay=value=>{if(!value)return dayFormat.format(new Date());let day=dayCache.get(value);if(day===undefined)dayCache.set(value,day=dayFormat.format(new Date(value)));return day;};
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
  // O parque já trouxe os mesmos cadastros: não baixa de novo.
  const shared=!force&&window.CampoParque?.liveRecords?.();
  if(shared){live=shared;setTimeout(()=>window.dispatchEvent(new Event('gestao-live-data')));return Promise.resolve();}
  liveRequest=window.CampoControl.api('/api/vera/live').then(result=>{live=result.records||[];}).catch(error=>{liveError=error.message;}).finally(()=>{liveRequest=null;if(onScreen)render();window.dispatchEvent(new Event('gestao-live-data'));});
  return liveRequest;
 }
 window.GestaoPotencialLive={get records(){return live;},get error(){return liveError;},load:force=>loadLive(force)};
 function ensure(force=false){
  const b=bridge();if(!b||!window.CampoControl?.authorized())return;
  b.loadPruning(force);void loadLive(force);
 }
 function buildPoints(){
  const b=bridge();if(!b)return null;
  const pruning=b.pruning,mapped=b.mapped,park=b.park;
  if(!pruning||!mapped)return null;
  const answers=window.GestaoPruningAnswers?.answers||null;
  const sig=[pruning.rows?.length,mapped.trees?.size,mapped.complete,park?.totals?.length,answers?.size||0,window.CampoT4?.versao||0].join('|');
  if(sig!==signature){signature=sig;allPoints=(window.CampoT4?.pontos||(list=>list))(C.points(pruning.rows||[],mapped.trees,mapped.complete,C.blockMunicipalities(park?.totals||[]),answers),{pacto:true});}
  return allPoints;
 }
 function options(list){
  const poles=[...new Set(list.map(point=>point.pole).filter(Boolean))].sort();
  const keepPoles=picked('pmoPole').length?picked('pmoPole'):chosen.poles.filter(value=>poles.includes(value));
  pole.set(poles.map(value=>[value,value]),keepPoles);
  const towns=[...new Set(list.filter(point=>!keepPoles.length||keepPoles.includes(point.pole)).map(point=>point.municipality).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const keepTowns=(picked('pmoTown').length?picked('pmoTown'):chosen.towns).filter(value=>towns.includes(value));
  town.set(towns.map(value=>[value,value]),keepTowns);
  section.set([['1','T1'],['2','T2'],['3','T3'],['4','T4 (só BT)']],picked('pmoSection').length?picked('pmoSection'):chosen.sections);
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
  const waiting=$('pmoMode').value==='real'&&!live&&!liveError;
  $('pmoSummary').innerHTML=[
   tile('Pontos MO PODA no recorte',num(total.points),`${num(total.mapped)} já mapeados · ${num(total.check)} a verificar · ${num(total.noId)} sem ID`),
   tile('Pontos a mapear (potencial)',num(total.todo),`MO potencial ${num(total.todoMo)} · ${pct(total.todo,total.points)} dos pontos`,true),
   tile('Valor do potencial · por poste | por MO',brl(total.todo*price)+' | '+brl(total.todoMo*price),`${num(total.todo)} postes ou ${num(total.todoMo)} MO × ${brl2(price)} (${String(us).replace('.',',')} US × ${brl2(usValue)})`),
   tile('MO que já saiu da conta',num(total.mappedMo),`${num(total.mapped)} postes com árvore cadastrada`),
   tile(`Capacidade ${start.slice(8,10)}/${start.slice(5,7)} a ${end.slice(8,10)}/${end.slice(5,7)}`,waiting?'Calculando ritmo…':num(capacity)+' pontos',`${num(count)} × ${num(perDay,1)} pontos/dia × ${num(days)} dias úteis`),
   tile('Cobertura do plano · postes | MO',num(total.covered)+' | '+num(total.coveredMo),`${pct(total.covered,total.todo)} dos postes · ${pct(total.coveredMo,total.todoMo)} do MO · vale ${brl(total.covered*price)} por poste | ${brl(total.coveredMo*price)} por MO`,true),
   tile('O que vai faltar · postes | MO',num(total.left)+' | '+num(total.leftMo),`vale ${brl(total.left*price)} por poste | ${brl(total.leftMo*price)} por MO`),
   tile('Pagamento dos motoqueiros',brl(pay.total),`${num(count)} × ${brl(Number($('pmoMonthly').value)||0)} × ${num(pay.months,pay.months%1?1:0)} meses · ${total.covered?brl2(costPoint)+' por poste coberto · '+brl2(pay.total/Math.max(1,total.coveredMo))+' por MO coberto':'sem pontos cobertos'}${price?' · empata com '+num(Math.ceil(pay.total/price))+' postes ou MO de uso mútuo':''}`)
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
  return `<tr class="pmo-n${level}"${canOpen?` data-open="${open.has(path)?1:0}" data-path="${esc(path)}"`:''}><td>${esc(node.name)}</td><td>${num(t.points)}</td><td>${num(t.mapped)}</td><td>${num(t.todo)}</td><td>${num(t.todoMo)}</td><td>${brl(t.todo*price)}</td><td>${brl(t.todoMo*price)}</td><td><span class="pmo-bar" style="width:${width}px"></span>${num(t.covered)} (${pct(t.covered,t.todo)}) · MO ${num(t.coveredMo)}</td><td>${num(t.left)} · MO ${num(t.leftMo)}</td><td>${brl(t.left*price)} | ${brl(t.leftMo*price)}</td></tr>`;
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
      html.push(`<tr class="pmo-n3"><td>${esc(point.id)}</td><td colspan="2">${esc(state)}</td><td>${point.state==='a_mapear'?1:0}</td><td>${num(point.mo)}</td><td>${point.state==='a_mapear'?brl(price):'—'}</td><td>${point.state==='a_mapear'?brl(point.mo*price):'—'}</td><td colspan="3">${esc([...point.orders.values()].map(o=>o.order+(o.day?' · '+o.day.split('-').reverse().join('/'):'')+(o.quantity!=null?' · QTD '+o.quantity:'')).join(' | '))}</td></tr>`);
     }
    }
   }
  }
  $('pmoTree').innerHTML=html.length?'<table><thead><tr><th>Polo / município / chave / poste</th><th>Pontos MO</th><th>Já mapeados</th><th>Postes a mapear</th><th>MO potencial</th><th>Valor por poste</th><th>Valor por MO</th><th>Cobre no plano (postes · MO)</th><th>Falta (postes · MO)</th><th>Valor que falta (poste | MO)</th></tr></thead><tbody>'+html.join('')+'</tbody></table>':'<p class="small">Nenhum ponto MO PODA no recorte.</p>';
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
  const data=[['POSTE','POLO','MUNICÍPIO','ALIMENTADOR','CHAVE','TRECHO','ZONA','SITUAÇÃO','ÁRVORES CADASTRADAS','MO','NO PLANO','VALOR POR POSTE','VALOR POR MO','LATITUDE','LONGITUDE','OS']];
  for(const p of view.filtered)data.push([p.id,p.pole,p.municipality,p.feeder,p.block,p.section,p.zone,p.state,p.mapped??'',p.mo,view.covered.has(p.id)?'SIM':'NÃO',p.state==='a_mapear'?view.price.toFixed(2).replace('.',','):'',p.state==='a_mapear'?(p.mo*view.price).toFixed(2).replace('.',','):'',p.lat??'',p.lon??'',[...p.orders.keys()].join(' | ')]);
  const url=URL.createObjectURL(new Blob(['﻿'+data.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='arbora-potencial-mo-poda-'+localDay()+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 let onScreen=false;
 window.addEventListener('gestao-vera-data',()=>{if(onScreen)render();});
 window.addEventListener('campo-unified-data',()=>{
  const shared=window.CampoParque?.liveRecords?.();
  if(!shared||shared===live)return;
  live=shared;liveError='';if(onScreen)render();window.dispatchEvent(new Event('gestao-live-data'));
 });
 window.addEventListener('campo-control-logout',()=>{live=null;allPoints=null;signature='';view=null;$('pmoTree').innerHTML='';$('pmoSummary').innerHTML='';});
 const observer=new IntersectionObserver(entries=>{onScreen=entries.at(-1).isIntersecting;if(onScreen){ensure();render();}},{rootMargin:'300px'});
 observer.observe(panel);
})();
