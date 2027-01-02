'use strict';
// Painel geral no topo da gestão: parque mapeado (base VERA + cadastros do campo), potencial MO PODA,
// quanto falta detectar, avanço da confirmação e quanto existe de fato (SIM) ou não existe mais (NÃO).
// Contagem por ponto (poste), independente do MO aplicado. Atualiza sozinho com as respostas do campo.
(()=>{
 const C=window.CampoPotencialMO,$=id=>document.getElementById(id);
 if(!C||!$('resumo')||!$('filters'))return;
 const num=(v,d=0)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(v||0);
 const pct=(a,b)=>b?num(100*a/b,1)+'%':'—';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const CAMPO='Campo (prévia)';
 const box=document.createElement('div');box.id='panoramaGeral';
 box.innerHTML=`<div class="intro" style="margin-bottom:10px;align-items:flex-end"><div><span class="eyebrow">PAINEL GERAL · VERA × POTENCIAL MO PODA</span></div>
  <div style="display:flex;gap:10px;align-items:flex-end"><label style="min-width:200px">Recorte pronto<select id="pgPreset" multiple></select></label><label style="min-width:170px">Trecho<select id="pgSection" multiple></select></label><label style="min-width:170px">Perímetro<select id="pgZone" multiple></select></label><span id="pgUpdated" class="muted"></span></div></div><div id="pgCards" class="cards"></div>
 <div class="intro" style="margin:4px 0 10px"><div><span class="eyebrow">VALOR E QUILOMETRAGEM · MOTOQUEIROS</span></div><span id="pgMoneyNote" class="muted"></span></div>
 <div id="pgMoney" class="cards"></div><div id="pgPeople" class="table-wrap" style="margin-bottom:23px"></div>`;
 $('filters').before(box);
 // Pré-filtro: T1 + T2 (pontos pactuados). Perímetro livre. A escolha fica salva neste navegador.
 const KEY='arbora.gestao.panorama.geral';
 const saved=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch{return null;}})()||{section:['1','2'],zone:[]};
 // A lista dos filtros múltiplos fora do formulário principal precisa do mesmo visual (caixa pequena + texto ao lado).
 const css=document.createElement('style');css.textContent='#panoramaGeral .msel-lista{display:grid;gap:1px;max-height:260px;overflow:auto}#panoramaGeral .msel-lista label{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:5px;cursor:pointer;font-size:12px;font-weight:500;color:var(--ink);white-space:nowrap}#panoramaGeral .msel-lista label:hover{background:var(--soft)}#panoramaGeral .msel-lista input{width:15px;height:15px;min-height:0;margin:0;flex:none;padding:0}#panoramaGeral .msel-pop input[type=search]{margin:0 0 6px}#panoramaGeral .msel-campo{min-width:170px}';document.head.append(css);
 // Recortes prontos (nada marcado de início): somam os pontos de cada recorte marcado e, quando há algum, valem no lugar de Trecho/Perímetro.
 const sectionOf=value=>String(value??'').trim().toUpperCase().match(/^(?:T\s*)?([1-4])(?:\.0+)?$/)?.[1]||'';
 const zoneOf=value=>{
  const zone=String(value??'').trim().toUpperCase();
  if(zone==='U'||zone.startsWith('URB'))return 'URBANO';
  if(zone==='R'||zone.startsWith('RUR'))return 'RURAL';
  return zone;
 };
 const PRESETS={t12:{label:'T1+T2 (total)',test:p=>p.section==='1'||p.section==='2'},t3u:{label:'T3 + Urbano',test:p=>p.section==='3'&&p.zone==='URBANO'},t4:{label:'T4 (só BT)',test:p=>p.section==='4'}};
 function inScope(record,P,S,Z){
  const point={section:sectionOf(record.section),zone:zoneOf(record.zone)};
  return P.length?P.some(id=>PRESETS[id].test(point)):(!S.size||S.has(point.section))&&(!Z.size||Z.has(point.zone));
 }
 const multi=typeof GestaoMulti!=='undefined'?{preset:GestaoMulti.mount($('pgPreset'),'Recorte pronto','Nenhum'),section:GestaoMulti.mount($('pgSection'),'Trecho','Todos os trechos'),zone:GestaoMulti.mount($('pgZone'),'Perímetro','Todos os perímetros')}:null;
 let zonesSig=null;
 const picked=id=>[...$(id).selectedOptions].map(o=>o.value).filter(Boolean);
 function setupFilters(points){
  if(!multi)return;
  const zones=[...new Set(points.map(p=>zoneOf(p.zone)).filter(Boolean))].sort(),sig=zones.join('|');
  if(sig===zonesSig)return;
  const first=zonesSig===null;zonesSig=sig;
  multi.preset.set(Object.entries(PRESETS).map(([k,v])=>[k,v.label]),first?(saved.preset||[]):picked('pgPreset'));
  multi.section.set([['1','T1'],['2','T2'],['3','T3'],['4','T4 (só BT)']],first?(saved.section||['1','2']).map(sectionOf):picked('pgSection'));
  multi.zone.set(zones.map(z=>[z,z]),(first?(saved.zone||[]).map(zoneOf):picked('pgZone')).filter(z=>zones.includes(z)));
 }
 // O mapa segue estes filtros (enquanto estiver vinculado).
 window.GestaoPanorama={PRESETS,filtro:()=>{const l=(id,k)=>multi&&zonesSig!==null?picked(id):saved[k]||[];return {preset:l('pgPreset','preset').filter(k=>PRESETS[k]),section:l('pgSection','section').map(sectionOf).filter(Boolean),zone:l('pgZone','zone').map(zoneOf).filter(Boolean)};}};
 box.addEventListener('change',()=>{try{localStorage.setItem(KEY,JSON.stringify({preset:picked('pgPreset'),section:picked('pgSection'),zone:picked('pgZone')}));}catch{}render();window.dispatchEvent(new Event('gestao-panorama-filtro'));});
 // Cartões do panorama: "Necessitam poda" e "Árvores a identificar" viram atalhos de filtro da tabela de cadastros.
 const SHORTCUT={'Necessitam poda':'poda','Árvores a identificar':'identification','Pendentes de preenchimento':'missing'};
 function decorate(){for(const m of document.querySelectorAll('#cards .metric')){const key=SHORTCUT[m.querySelector('span')?.textContent?.trim()];if(!key||m.dataset.shortcut)continue;m.dataset.shortcut=key;m.style.cursor='pointer';m.title='Clique para filtrar a tabela de cadastros';m.setAttribute('role','button');m.tabIndex=0;}}
 new MutationObserver(decorate).observe($('cards'),{childList:true});
 function shortcut(key){
  const list=[...document.querySelectorAll('#state .msel-lista input')];if(!list.length)return;
  const only=list.filter(i=>i.checked).map(i=>i.value),already=only.length===1&&only[0]===key;
  list.forEach(i=>{i.checked=!already&&i.value===key;});
  (list.find(i=>i.value===key)||list[0]).dispatchEvent(new Event('change',{bubbles:true}));
  $('cadastros')?.scrollIntoView({behavior:'smooth',block:'start'});
 }
 $('cards').addEventListener('click',e=>{const m=e.target.closest('.metric[data-shortcut]');if(m)shortcut(m.dataset.shortcut);});
 $('cards').addEventListener('keydown',e=>{const m=e.target.closest('.metric[data-shortcut]');if(m&&(e.key==='Enter'||e.key===' ')){e.preventDefault();shortcut(m.dataset.shortcut);}});
 const card=(label,value,note)=>`<div class="metric"><span>${esc(label)}</span><strong>${value}</strong><small>${note}</small></div>`;
 let asked=false,drawnInputs=null;
 function render(){
  if(!window.CampoControl?.authorized?.()){box.hidden=true;return;}
  box.hidden=false;
  const b=window.GestaoVeraBridge,A=window.GestaoPruningAnswers,snap=window.CampoParque?.unifiedSnapshot?.();
  if(!asked&&b){asked=true;b.loadPruning?.();b.load?.();if(A&&!A.loaded)A.load?.();}
  const trees=snap?.trees||[],cards=[];
  if(!b?.pruning||!b?.mapped){
   cards.push(card('Parque mapeado (base VERA + campo)','…','Carregando o recorte de comparação.'));
   cards.push(card('Pontos pactuados','…','Carregando histórico MO PODA.'));
   $('pgCards').innerHTML=cards.join('');return;
  }
  // Refaz as contas só quando algum dado, filtro ou o dia mudou.
  const L=window.GestaoPotencialLive;
  const inputs=[b.pruning,b.mapped,b.park,b.coverage,snap?.trees,snap?.catalogReady,A?.answers,window.CampoT4?.versao,L?.records,L?.error,window.CampoRouteSnapshot,localDay(),localStorage.getItem('arbora.gestao.controle.motoqueiros'),
   multi?JSON.stringify(['pgPreset','pgSection','pgZone'].map(picked)):''];
  if(drawnInputs&&inputs.every((value,i)=>value===drawnInputs[i])){
   if(A?.at)$('pgUpdated').textContent='confirmações lidas às '+A.at.toLocaleTimeString('pt-BR',{timeZone:'America/Rio_Branco'})+' · atualiza sozinho';
   return;
  }
  drawnInputs=null;
  const t4=window.CampoT4?.pontos||(list=>list);
  const all=t4(C.points(b.pruning.rows||[],b.mapped.trees,b.mapped.complete,C.blockMunicipalities(b.park?.totals||[]),A?.answers||null).filter(p=>p.post));
  setupFilters([...all,...trees.map(t=>({zone:t.zona}))]);
  const S=new Set(multi?picked('pgSection'):['1','2']),Z=new Set(multi?picked('pgZone'):[]);
  const P=multi?picked('pgPreset').filter(k=>PRESETS[k]):[];
  const matches=record=>inScope(record,P,S,Z);
  // Poste ligado agora ao T1/T2 pelo vão da MT entra no total geral, mas não aumenta o pactuado dos recortes.
  const geral=!P.length&&(!S.size||S.size===4),pactuado=p=>matches(p.novoT12&&!geral?{...p,section:''}:p);
  const points=all.filter(pactuado),foraPacto=all.filter(p=>p.novoT12&&matches(p)&&!pactuado(p)).length;
  const pointByPost=new Map(all.map(p=>[p.post,p]));
  const mappedPosts=new Set();
  let vera=0,novas=0,updates=0,ligadas=0;
  for(const tree of trees){
   const post=C.postId(tree.poste),point=pointByPost.get(post);
   const ligado=point?.sectionBase===''&&point.section!=='4';
   if(!matches({section:(ligado&&sectionOf(tree.trecho))||sectionOf(point?.section)||tree.trecho,zone:zoneOf(point?.zone)||tree.zona}))continue;
   if(tree.trechoBase===''&&tree.trecho!=='T4'&&(!point||point.sectionBase===''))ligadas++;
   if(tree.origem===CAMPO)novas++;
   else{vera++;if(tree.campoId)updates++;}
   if(point&&pactuado(point))mappedPosts.add(post);
  }
  const recorte=P.length?P.map(k=>PRESETS[k].label).join(' + '):[S.size?[...S].sort().map(v=>'T'+v).join('+'):'todos os trechos',Z.size?[...Z].join('+'):''].filter(Boolean).join(' · ');
  for(const id of ['pgSection','pgZone']){const w=$(id)?.closest('.msel-campo');if(w){w.style.opacity=P.length?.45:'';w.title=P.length?'Recorte pronto marcado: ele vale no lugar deste filtro':'';}}
  const total=points.length,moTotal=points.reduce((s,p)=>s+p.mo,0);
  const parkReady=Boolean(snap?.catalogReady||trees.length);
  cards.push(card(`Parque mapeado · ${recorte}`,parkReady?num(vera+novas)+' registros':'…',
   parkReady?`VERA ${num(vera)} + ${num(novas)} novos do campo · ${num(updates)} atualizados<br>${num(mappedPosts.size)} de ${num(total)} postes pactuados com árvore cadastrada${ligadas&&!geral?`<br>inclui ${num(ligadas)} que estavam sem trecho`:''}`:'Carregando o parque VERA + campo.'));
  const yes=points.filter(p=>p.mapped>0||p.answer?.answer==='existe'),no=points.filter(p=>!(p.mapped>0)&&p.answer?.answer==='nao_existe');
  const resolved=yes.length+no.length,left=points.filter(p=>!(p.mapped>0)&&p.answer?.answer!=='existe'&&p.answer?.answer!=='nao_existe');
  const moLeft=left.reduce((s,p)=>s+p.mo,0),unk=left.filter(p=>p.answer?.answer==='nao_verificado').length;
  const yesField=yes.filter(p=>!(p.mapped>0)).length,treesField=yes.reduce((s,p)=>s+(p.mapped>0?p.mapped:Number(p.answer?.trees)||0),0);
  const fieldAll=points.filter(p=>p.answer?.answer==='existe').length,overlap=fieldAll-yesField;
  cards.push(card(`Pontos pactuados · ${recorte}`,num(total)+' postes',`${num(moTotal)} MO PODA no histórico deste recorte${foraPacto?`<br>+ ${num(foraPacto)} postes que estavam sem trecho, fora do pactuado`:''}`));
  cards.push(card('Falta detectar',num(left.length)+' postes',`${pct(left.length,total)} do potencial · ${num(moLeft)} MO${unk?` · ${num(unk)} para voltar`:''}`));
  cards.push(card('Avanço da confirmação',pct(resolved,total),`${num(resolved)} de ${num(total)} pontos resolvidos (cadastro no poste ou resposta do campo)`));
  cards.push(card('Existe de fato — SIM',`${num(yes.length)} <span style="font-size:15px">(${pct(yes.length,resolved)})</span>`,`${num(treesField)} árvores · ${num(yes.length-yesField)} com árvore cadastrada no poste${overlap?` (${num(overlap)} deles também confirmados no campo)`:''} + ${num(yesField)} só confirmados no campo · cada poste conta 1 vez`));
  const remoteNo=no.filter(p=>p.answer?.confirmationMode==='admin_remote').length;
  cards.push(card('Não existe mais — NÃO',`${num(no.length)} <span style="font-size:15px">(${pct(no.length,resolved)})</span>`,
   remoteNo?`${num(no.length-remoteNo)} com GPS no local · ${num(remoteNo)} pela administração`:'confirmados com GPS no local do poste'));
  $('pgCards').innerHTML=cards.join('');
  try{paintMoney(all,matches,recorte);}catch(error){$('pgMoneyNote').textContent='Não foi possível calcular valor e km: '+error.message;}
  drawnInputs=inputs;if(multi)drawnInputs[drawnInputs.length-1]=JSON.stringify(['pgPreset','pgSection','pgZone'].map(picked));
  $('pgUpdated').textContent=A?.at?'confirmações lidas às '+A.at.toLocaleTimeString('pt-BR',{timeZone:'America/Rio_Branco'})+' · atualiza sozinho':'';
 }
 // ---------- valor por poste (R$ e US) e km percorrido ----------
 const K=window.CampoControleMotoqueiros,R=typeof CampoRoutes!=='undefined'?CampoRoutes:null;
 const brl=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(v||0);
 const brl2=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2}).format(v||0);
 const km=m=>num((m||0)/1000,1)+' km';
 const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco'}),dayCache=new Map();
 // Cada data é convertida uma vez: são milhares de cadastros a cada atualização.
 const localDay=value=>{if(!value)return dayFormat.format(new Date());let day=dayCache.get(value);if(day===undefined)dayCache.set(value,day=dayFormat.format(new Date(value)));return day;};
 const MONTH=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
 function ctlSaved(){try{return JSON.parse(localStorage.getItem('arbora.gestao.controle.motoqueiros')||'{}');}catch{return {};}}
 function routeKm(actor){
  const snap=window.CampoRouteSnapshot;if(!snap||!R)return null;
  const mine=(snap.routes||[]).filter(r=>!r.deletedAt&&!r.homologation&&!/teste/i.test(r.name||'')&&K.sameActor(r.operator||'',actor));
  const byDay=new Map();
  for(const parts of R.campaignParts(mine)){
   const ids=new Set(parts.map(p=>p.id)),spans=parts.flatMap(p=>p.spans),visits=(snap.visits||[]).filter(v=>ids.has(v.routeId));
   for(const e of R.dailyCoverage(spans,visits))byDay.set(e.day,(byDay.get(e.day)||0)+(e.metres||0)+(e.sharedMetres||0));
  }
  return byDay;
 }
 function paintMoney(points,matches,recorte){
  if(!K){$('pgMoney').innerHTML='';return;}
  const saved=ctlSaved(),cfg={...K.DEFAULTS,...(saved.config||{})},perPost=cfg.usPerPost*cfg.usValue,today=localDay(),month=today.slice(0,7);
  const L=window.GestaoPotencialLive,A=window.GestaoPruningAnswers;
  if(L&&!L.records&&!L.error)L.load();
  const records=L?.records||[];
  let actors=(saved.people||[]).filter(Boolean);
  if(!actors.length)actors=[...new Set(records.map(r=>String(r.actor||'').trim()).filter(a=>/LUCIVALDO|HERLEN/i.test(a)))];
  const measured=records.length?K.measure({records,answers:[...(A?.answers?.values?.()||[])],points,actors,start:'2000-01-01',end:today,dayOf:localDay,postId:C.postId,onlyPruning:saved.scope==='poda'}):[];
  const monthN=measured.filter(m=>m.month===month).length,totalN=measured.length;
  const plan=K.plan(cfg),contractPosts=plan.months.reduce((s,m)=>s+m.meta,0),contractValue=cfg.monthly*plan.months.length;
  // rede do recorte: histórico VERA + SGM + rotas (tudo o que já foi inspecionado) × rede total
  const cov=(window.GestaoVeraBridge?.coverage||[]).filter(matches);
  const covDone=cov.reduce((s,g)=>s+(g.done||0),0),covTotal=cov.reduce((s,g)=>s+(g.total||0),0);
  const people=actors.map(a=>{const mine=measured.filter(m=>m.actor===a),byDay=routeKm(a);
   const kmAll=byDay?[...byDay.values()].reduce((s,v)=>s+v,0):null,kmMonth=byDay?[...byDay].filter(([d])=>d.startsWith(month)).reduce((s,[,v])=>s+v,0):null;
   return {name:a,month:mine.filter(m=>m.month===month).length,total:mine.length,kmAll,kmMonth,days:byDay?[...byDay.values()].filter(v=>v>0).length:0};});
  const kmTeam=people.reduce((s,p)=>s+(p.kmAll||0),0),kmTeamMonth=people.reduce((s,p)=>s+(p.kmMonth||0),0),label=MONTH[Number(month.slice(5))-1]+'/'+month.slice(2,4);
  const money=n=>`${brl(n*perPost)} · ${num(n*cfg.usPerPost,1)} US`;
  $('pgMoney').innerHTML=[
   card('Valor por poste',brl2(perPost),`${num(cfg.usPerPost,2)} US × ${brl2(cfg.usValue)} por US · cada poste levantado conta 1 vez`),
   card('Mês atual ('+label+')',num(monthN)+' postes',money(monthN)),
   card('Acumulado',num(totalN)+' postes',`${money(totalN)} · ${pct(totalN,contractPosts)} do contrato`),
   card('Total do contrato',brl(contractValue),`${num(contractPosts)} postes · ${num(contractPosts*cfg.usPerPost,1)} US · ${plan.months.length} meses × ${brl(cfg.monthly)}`),
   card('Rede inspecionada · '+recorte,covTotal?pct(covDone,covTotal):'…',covTotal?`${km(covDone)} de ${km(covTotal)} (todo o histórico: VERA, SGM e rotas)`:cov.length||!(window.GestaoVeraBridge?.coverage||[]).length||!recorte.includes('T4')?'carregando cobertura da rede…':'T4 é só baixa tensão: não tem km de rede MT'),
   card('Percorrido pelos motoqueiros',window.CampoRouteSnapshot?km(kmTeam):'…',window.CampoRouteSnapshot?`${km(kmTeamMonth)} em ${label}${covTotal?' · '+pct(kmTeam,covTotal)+' da rede do recorte':''}`:'carregando rotas…')
  ].join('');
  $('pgPeople').innerHTML=people.length?'<table><thead><tr><th>Motoqueiro</th><th>Postes '+esc(label)+'</th><th>R$ '+esc(label)+'</th><th>US '+esc(label)+'</th><th>Postes acumulado</th><th>R$ acumulado</th><th>US acumulado</th><th>Km '+esc(label)+'</th><th>Km acumulado</th><th>Dias com km</th><th>Km por dia</th></tr></thead><tbody>'+
   people.map(p=>`<tr><td>${esc(p.name)}</td><td>${num(p.month)}</td><td>${brl(p.month*perPost)}</td><td>${num(p.month*cfg.usPerPost,1)}</td><td>${num(p.total)}</td><td>${brl(p.total*perPost)}</td><td>${num(p.total*cfg.usPerPost,1)}</td><td>${p.kmMonth==null?'…':km(p.kmMonth)}</td><td>${p.kmAll==null?'…':km(p.kmAll)}</td><td>${num(p.days)}</td><td>${p.days?km(p.kmAll/p.days):'—'}</td></tr>`).join('')+
   `<tr><td><b>Total</b></td><td><b>${num(monthN)}</b></td><td><b>${brl(monthN*perPost)}</b></td><td>${num(monthN*cfg.usPerPost,1)}</td><td><b>${num(totalN)}</b></td><td><b>${brl(totalN*perPost)}</b></td><td>${num(totalN*cfg.usPerPost,1)}</td><td>${km(kmTeamMonth)}</td><td>${km(kmTeam)}</td><td></td><td></td></tr></tbody></table>`:
   '<p class="small">Carregando os cadastros dos motoqueiros…</p>';
  $('pgMoneyNote').textContent=`poste levantado = primeira árvore cadastrada no poste pelo motoqueiro ou "não existe mais" confirmado no local · motoqueiros: ${actors.join(', ')||'—'} (mude no Controle mensal)`;
 }
 window.addEventListener('gestao-routes-data',()=>{clearTimeout(t);t=setTimeout(render,200);});
 let t=0;const later=()=>{clearTimeout(t);t=setTimeout(render,200);};
 for(const ev of ['gestao-vera-data','gestao-live-data','campo-unified-data','campo-t4'])window.addEventListener(ev,later);
 window.addEventListener('campo-control-logout',()=>{asked=false;drawnInputs=null;$('pgCards').innerHTML='';box.hidden=true;});
 setInterval(()=>{if(!document.hidden)render();},15000);
 setTimeout(render,2500);
})();
