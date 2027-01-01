'use strict';
// Gestão: confirmação dos pontos de poda em campo, contada por PONTO (existe ou não, e quantas árvores de fato),
// e não pelo MO aplicado. Painel gerencial (avanço, situação, motoqueiros) + painel detalhado por polo → cidade → chave → poste.
(()=>{
 const C=window.CampoPotencialMO,$=id=>document.getElementById(id);
 if(!C||typeof GestaoMulti==='undefined')return;
 let onScreen=false,answersText='';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=(value,digits=0)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value||0);
 const pct=(a,b)=>b?num(100*a/b,1)+'%':'—';
 const upper=value=>String(value??'').trim().toUpperCase();
 const STATES=[
  ['com_arvore','Com árvore cadastrada','#2e7d32'],['existe','Existe · falta cadastrar','#7cb342'],['sem_arvore','Não existe mais','#757575'],
  ['nao_verificado','Não verificado','#1565c0'],['passou','Passou sem resposta','#c62828'],['na_rota','Na rota · aguardando','#f9a825'],['fora','Fora de rota','#d35400']
 ];
 const LABEL=Object.fromEntries(STATES.map(([k,l])=>[k,l]));
 // ---------- dados das respostas (compartilhados com o mapa e o potencial) ----------
 const store={answers:new Map(),routes:[],routePosts:new Map(),loaded:false,error:'',history:0,fresh:new Map(),at:null};
 window.GestaoPruningAnswers=store;
 let request=null;
 async function loadAnswers(force=false){
  if(request||store.loaded&&!force||!window.CampoControl?.authorized?.())return request;
  let changed=true;
  request=window.CampoControl.api('/api/vera/pruning-answers').then(r=>{
   const text=JSON.stringify([r.answers,r.routes,r.routePosts,r.history]);
   changed=text!==answersText||!store.loaded||Boolean(store.error);answersText=text;
   if(!changed){store.at=new Date();return;}
   const before=new Set([...store.answers.values()].map(a=>a.id));
   store.answers=new Map((r.answers||[]).map(a=>[String(a.post),a]));
   if(store.loaded)for(const a of store.answers.values())if(!before.has(a.id))store.fresh.set(a.id,Date.now());
   store.at=new Date();store.routes=r.routes||[];store.routePosts=new Map(r.routePosts||[]);store.history=r.history||0;store.loaded=true;store.error='';
  }).catch(error=>{store.error=/desconhecida|404|não encontrad/i.test(error.message)?'A API de confirmação ainda não foi publicada.':error.message;store.loaded=true;})
   .finally(()=>{request=null;if(changed)window.dispatchEvent(new Event('gestao-vera-data'));else paintReading();});
  return request;
 }
 window.GestaoPruningAnswers.load=loadAnswers;
 // ---------- painel ----------
 const panel=document.createElement('article');panel.id='confirmacaoPontos';panel.className='panel coverage-projection';
 panel.innerHTML=`<div class="panel-head"><div><span class="eyebrow">CONFIRMAÇÃO DOS PONTOS DE PODA · POR PONTO</span><h3>O ponto existe? Quantas árvores de fato?</h3></div><span id="cpUpdated" class="small"></span></div>
 <p class="small">Cada ponto (poste das OS de poda) conta uma vez, independente do MO aplicado. O avanço sobe quando o campo confirma o ponto: árvore cadastrada no poste, "existe" ou "não existe mais". "Passou sem resposta" = ponto de uma rota já encerrada sem cadastro nem resposta.</p>
 <h4>Em tempo real <span id="cpLive" class="small"></span></h4>
 <div id="cpToday" class="coverage-summary"></div>
 <div id="cpFeed" class="table-wrap" style="max-height:340px;overflow:auto"></div>
 <div class="coverage-filters"><label>Polo<select id="cpPole"></select></label><label>Cidade<select id="cpTown"></select></label><label>Trecho<select id="cpSection"></select></label><label>Situação<select id="cpState"></select></label><label>Motoqueiro<select id="cpPerson"></select></label></div>
 <div id="cpSummary" class="coverage-summary"></div>
 <h4>Por motoqueiro</h4><div id="cpPeople" class="table-wrap"></div>
 <h4>Detalhado por local <span class="small">(clique para abrir polo → cidade → chave → poste)</span></h4>
 <div class="vera-progress-actions"><button type="button" id="cpMap">Ver no mapa os pendentes do recorte</button><button type="button" id="cpCsv">Baixar planilha (CSV)</button><button type="button" id="cpReload">Atualizar</button></div>
 <div id="cpTree" class="table-wrap pmo-tree"></div><p id="cpNote" class="small" role="status"></p>`;
 ($('potencialMO')||$('coverageProjection')||$('veraProgress'))?.after(panel);
 const multi={pole:GestaoMulti.mount($('cpPole'),'Polo','Todos os polos'),town:GestaoMulti.mount($('cpTown'),'Cidade','Todas as cidades'),section:GestaoMulti.mount($('cpSection'),'Trecho','Todos os trechos'),state:GestaoMulti.mount($('cpState'),'Situação','Todas as situações'),person:GestaoMulti.mount($('cpPerson'),'Motoqueiro','Todos')};
 const picked=id=>[...$(id).selectedOptions].map(o=>o.value).filter(Boolean);
 let open=new Set(),view=null,sig='',points=[];
 function build(){
  const b=window.GestaoVeraBridge;if(!b?.pruning||!b?.mapped)return false;
  const s=[b.pruning.rows?.length,b.mapped.trees?.size,b.park?.totals?.length,store.answers.size,store.history,store.routes.length,window.CampoT4?.versao||0].join('|');
  if(s===sig)return true;sig=s;
  const routes=new Map(store.routes.map(r=>[r.id,r]));
  points=(window.CampoT4?.pontos||(list=>list))(C.points(b.pruning.rows||[],b.mapped.trees,b.mapped.complete,C.blockMunicipalities(b.park?.totals||[]),store.answers).filter(p=>p.post),{pacto:true}).map(p=>{
   const a=p.answer,rs=(store.routePosts.get(p.post)||[]).map(id=>routes.get(id)).filter(Boolean),closed=rs.filter(r=>r.closed);
   const state=p.mapped>0?'com_arvore':a?.answer==='existe'?'existe':a?.answer==='nao_existe'?'sem_arvore':a?.answer==='nao_verificado'?'nao_verificado':closed.length?'passou':rs.length?'na_rota':'fora';
   const person=a?.actorName||(closed[0]||rs[0])?.assigneeName||'';
   return {...p,cstate:state,trees:p.mapped>0?p.mapped:a?.answer==='existe'?Number(a.trees)||0:0,person,routes:rs};
  });
  return true;
 }
 function counts(list){
  const out={total:list.length,trees:0};for(const [k] of STATES)out[k]=0;
  for(const p of list){out[p.cstate]++;out.trees+=p.trees;}
  out.confirmed=out.com_arvore+out.existe+out.sem_arvore;out.left=out.total-out.confirmed;
  return out;
 }
 function options(){
  const set=(m,id,values,labels=v=>v)=>{const keep=picked(id);m.set(values.map(v=>[v,labels(v)]),keep.filter(v=>values.includes(v)));};
  const uniq=f=>[...new Set(points.map(f).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'pt-BR'));
  set(multi.pole,'cpPole',uniq(p=>p.pole));
  const poles=picked('cpPole');set(multi.town,'cpTown',uniq(p=>!poles.length||poles.includes(p.pole)?p.municipality:''));
  set(multi.section,'cpSection',['1','2','3','4'],v=>v==='4'?'T4 (só BT)':'T'+v);
  set(multi.state,'cpState',STATES.map(s=>s[0]),v=>LABEL[v]);
  set(multi.person,'cpPerson',uniq(p=>p.person));
 }
 function filtered(){
  const P=new Set(picked('cpPole')),T=new Set(picked('cpTown')),S=new Set(picked('cpSection')),E=new Set(picked('cpState')),W=new Set(picked('cpPerson'));
  return points.filter(p=>(!P.size||P.has(p.pole))&&(!T.size||T.has(p.municipality))&&(!S.size||S.has(p.section))&&(!E.size||E.has(p.cstate))&&(!W.size||W.has(p.person)));
 }
 function tile(label,value,note='',hi=false){return `<div${hi?' class="destaque"':''}><span>${esc(label)}</span><strong>${value}</strong>${note?`<span>${note}</span>`:''}</div>`;}
 function render(){
  if(!window.CampoControl?.authorized?.()){$('cpNote').textContent='Entre como administrador.';return;}
  void loadAnswers();
  if(!build()){$('cpNote').textContent='Carregando pontos MO PODA…';window.GestaoVeraBridge?.loadPruning?.();return;}
  options();
  const list=filtered(),c=counts(list);
  $('cpSummary').innerHTML=[
   tile('Pontos no recorte',num(c.total),`${num(c.confirmed)} confirmados · ${num(c.left)} pendentes`),
   tile('Avanço da confirmação',pct(c.confirmed,c.total),'pontos confirmados ÷ pontos',true),
   tile('Com árvore',num(c.com_arvore+c.existe)+' pontos',`<b>${num(c.trees)}</b> árvores de fato · ${num(c.existe)} ainda sem cadastro`),
   tile('Não existe mais',num(c.sem_arvore)+' pontos',`${pct(c.sem_arvore,c.confirmed)} dos confirmados`),
   tile('Passou sem resposta',num(c.passou)+' pontos','rota encerrada sem cadastro nem resposta',c.passou>0),
   tile('Não verificado',num(c.nao_verificado)+' pontos','voltar ao local'),
   tile('Na rota · aguardando',num(c.na_rota)+' pontos','rotas em andamento'),
   tile('Fora de rota',num(c.fora)+' pontos','ainda não planejados')
  ].join('');
  // por motoqueiro
  const people=new Map();
  for(const p of list){if(!p.person)continue;if(!people.has(p.person))people.set(p.person,[]);people.get(p.person).push(p);}
  $('cpPeople').innerHTML=people.size?'<table><thead><tr><th>Motoqueiro</th><th>Pontos na rota</th><th>Com árvore</th><th>Árvores de fato</th><th>Não existe mais</th><th>Não verificado</th><th>Passou sem resposta</th><th>Taxa sem resposta</th></tr></thead><tbody>'+
   [...people].sort((a,b)=>b[1].length-a[1].length).map(([name,ps])=>{const k=counts(ps);return `<tr><td>${esc(name)}</td><td>${num(k.total)}</td><td>${num(k.com_arvore+k.existe)}</td><td>${num(k.trees)}</td><td>${num(k.sem_arvore)}</td><td>${num(k.nao_verificado)}</td><td>${num(k.passou)}</td><td>${pct(k.passou,k.total)}</td></tr>`;}).join('')+'</tbody></table>':
   `<p class="small">${store.error||'Sem pontos de poda em rotas dos motoqueiros neste recorte.'}</p>`;
  view=list;paintTree();paintFeed(list);
  const b=window.GestaoVeraBridge;
  $('cpUpdated').textContent=store.loaded?`${num(store.history)} respostas registradas`:'';
  $('cpNote').textContent=store.error||'';
 }
 function row(level,name,list,path){
  const k=counts(list);
  return `<tr class="pmo-n${level}" data-open="${open.has(path)?1:0}" data-path="${esc(path)}"><td>${esc(name)}</td><td>${num(k.total)}</td><td>${pct(k.confirmed,k.total)}</td><td>${num(k.com_arvore+k.existe)}</td><td>${num(k.trees)}</td><td>${num(k.sem_arvore)}</td><td>${num(k.passou)}</td><td>${num(k.nao_verificado)}</td><td>${num(k.na_rota+k.fora)}</td></tr>`;
 }
 function group(list,key){const m=new Map();for(const p of list){const k=key(p)||'—';if(!m.has(k))m.set(k,[]);m.get(k).push(p);}return [...m].sort((a,b)=>b[1].length-a[1].length);}
 // Feed das confirmações (as mais recentes primeiro), respeitando os filtros do painel.
 function paintFeed(list){
  const tz={timeZone:'America/Rio_Branco'},today=new Intl.DateTimeFormat('sv-SE',tz).format(new Date());
  const ans=list.filter(p=>p.answer).sort((a,b)=>String(b.answer.createdAt).localeCompare(String(a.answer.createdAt)));
  const day=ans.filter(p=>p.answer.createdAt&&new Intl.DateTimeFormat('sv-SE',tz).format(new Date(p.answer.createdAt))===today);
  const k=xs=>({yes:xs.filter(p=>p.answer.answer==='existe'),no:xs.filter(p=>p.answer.answer==='nao_existe'),unk:xs.filter(p=>p.answer.answer==='nao_verificado')});
  const t=k(day),all=k(ans),trees=xs=>xs.reduce((s,p)=>s+(Number(p.answer.trees)||0),0);
  $('cpToday').innerHTML=[
   tile('Confirmados hoje',num(day.length)+' pontos',`✓ ${num(t.yes.length)} com ${num(trees(t.yes))} árvores · ✕ ${num(t.no.length)} não existe · ? ${num(t.unk.length)}`,true),
   tile('Total confirmado',num(ans.length)+' pontos',`✓ ${num(all.yes.length)} com ${num(trees(all.yes))} árvores · ✕ ${num(all.no.length)} · ? ${num(all.unk.length)}`),
   tile('Último registro',ans[0]?new Date(ans[0].answer.createdAt).toLocaleTimeString('pt-BR',{...tz,hour:'2-digit',minute:'2-digit'}):'—',ans[0]?esc(ans[0].answer.actorName||''):'nenhuma confirmação ainda')
  ].join('');
  const now=Date.now();
  $('cpFeed').innerHTML=ans.length?'<table><thead><tr><th>Quando</th><th>Motoqueiro</th><th>Poste</th><th>Resultado</th><th>Local</th><th>GPS</th><th></th></tr></thead><tbody>'+
   ans.slice(0,60).map(p=>{const a=p.answer,isNew=now-(store.fresh.get(a.id)||0)<180000;
    const res=a.answer==='existe'?`✓ <b>${num(a.trees)}</b> árvore(s)`:a.answer==='nao_existe'?'✕ não existe mais':`? não conseguiu ver${a.reason?' · '+esc(a.reason):''}`;
    return `<tr${isNew?' style="background:#e7f7ea"':''}><td>${isNew?'🆕 ':''}${esc(new Date(a.createdAt).toLocaleString('pt-BR',{...tz,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))}</td><td>${esc(a.actorName||'—')}</td><td>${esc(p.id)}</td><td>${res}</td><td>${esc(p.municipality||'')} · ${esc(p.feeder)} / ${esc(p.block||'')}</td><td>${a.confirmationMode==='admin_remote'?'Administrativa':a.distance!=null?esc(a.distance)+' m':'—'}</td><td><button type="button" class="secondary" data-focus="${esc(p.post)}">Ver no mapa</button></td></tr>`;}).join('')+'</tbody></table>':
   `<p class="small">${store.error||'Nenhuma confirmação de campo registrada ainda nos pontos deste recorte.'}</p>`;
  paintReading();
 }
 function paintReading(){
  $('cpLive').textContent=store.at?`· atualiza sozinho a cada 45 s · última leitura ${store.at.toLocaleTimeString('pt-BR',{timeZone:'America/Rio_Branco'})}`:'';
 }
 function paintTree(){
  if(!view)return;const html=[];
  for(const [pole,a] of group(view,p=>p.pole||'Sem polo')){
   const pp='p:'+pole;html.push(row(0,pole,a,pp));if(!open.has(pp))continue;
   for(const [town,b] of group(a,p=>p.municipality||'Sem cidade')){
    const tp=pp+'|t:'+town;html.push(row(1,town,b,tp));if(!open.has(tp))continue;
    for(const [block,c] of group(b,p=>p.feeder+' / '+(p.block||'sem chave')).slice(0,400)){
     const kp=tp+'|k:'+block;html.push(row(2,block,c,kp));if(!open.has(kp))continue;
     for(const p of c.slice(0,300))html.push(`<tr class="pmo-n3"><td>${esc(p.id)}</td><td colspan="2">${esc(LABEL[p.cstate])}</td><td>${p.trees?num(p.trees)+' árv.':'—'}</td><td colspan="2">${esc(p.person||'—')}${p.answer?.createdAt?' · '+esc(new Date(p.answer.createdAt).toLocaleDateString('pt-BR')):''}</td><td colspan="3">MO ${num(p.mo)}${p.answer?.reason?' · '+esc(p.answer.reason):''}${p.answer?.distance!=null?' · GPS a '+num(p.answer.distance)+' m':''}</td></tr>`);
    }
   }
  }
  $('cpTree').innerHTML=html.length?'<table><thead><tr><th>Polo / cidade / chave / poste</th><th>Pontos</th><th>Avanço</th><th>Com árvore</th><th>Árvores de fato</th><th>Não existe</th><th>Passou sem resposta</th><th>Não verificado</th><th>Pendentes</th></tr></thead><tbody>'+html.join('')+'</tbody></table>':'<p class="small">Nenhum ponto no recorte.</p>';
 }
 $('cpFeed').addEventListener('click',e=>{const b=e.target.closest('[data-focus]');if(b)window.dispatchEvent(new CustomEvent('pot-focus',{detail:{post:b.dataset.focus}}));});
 $('cpTree').addEventListener('click',e=>{const tr=e.target.closest('tr[data-path]');if(!tr)return;const p=tr.dataset.path;open.has(p)?open.delete(p):open.add(p);paintTree();});
 panel.addEventListener('change',()=>render());
 $('cpReload').onclick=()=>{sig='';void loadAnswers(true);window.GestaoVeraBridge?.loadPruning?.(true);};
 $('cpMap').onclick=()=>{
  if(!view||!window.CampoControlMap)return;
  const pts=view.filter(p=>['passou','nao_verificado','na_rota','fora'].includes(p.cstate)&&p.lat!=null).slice(0,6000).map(p=>({lat:p.lat,lon:p.lon,pointMapped:false,difference:0,label:p.id+' · '+LABEL[p.cstate]+(p.person?' · '+p.person:'')+' · '+p.feeder+' / '+p.block}));
  window.CampoControlMap.inspectionPendencies([],pts);
 };
 $('cpCsv').onclick=()=>{
  if(!view)return;
  const cell=v=>{let t=String(v??'');if(/^[=+@-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';};
  const rows=[['POSTE','SITUAÇÃO','ÁRVORES DE FATO','MO','POLO','CIDADE','ALIMENTADOR','CHAVE','TRECHO','MOTOQUEIRO','RESPOSTA EM','MOTIVO','DISTÂNCIA GPS (m)','LATITUDE','LONGITUDE']];
  for(const p of view)rows.push([p.id,LABEL[p.cstate],p.trees,p.mo,p.pole,p.municipality,p.feeder,p.block,'T'+p.section,p.person,p.answer?.createdAt||'',p.answer?.reason||'',p.answer?.distance??'',p.lat??'',p.lon??'']);
  const url=URL.createObjectURL(new Blob(['﻿'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='arbora-confirmacao-pontos-poda.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 window.addEventListener('gestao-vera-data',()=>{if(!onScreen)return;clearTimeout(panel._t);panel._t=setTimeout(render,120);});
 window.addEventListener('campo-control-logout',()=>{store.answers=new Map();store.routes=[];store.routePosts=new Map();store.loaded=false;answersText='';sig='';points=[];view=null;$('cpTree').innerHTML='';$('cpSummary').innerHTML='';});
 new IntersectionObserver(entries=>{onScreen=entries.at(-1).isIntersecting;if(onScreen)render();},{rootMargin:'300px'}).observe(panel);
 setTimeout(()=>{if(window.CampoControl?.authorized?.())void loadAnswers();},4000);
 // Tempo real: relê as respostas do campo a cada 45 s com a página aberta (e ao voltar para a aba).
 setInterval(()=>{if(!document.hidden&&window.CampoControl?.authorized?.())void loadAnswers(true);},45000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&window.CampoControl?.authorized?.()&&(!store.at||Date.now()-store.at>30000))void loadAnswers(true);});
})();
