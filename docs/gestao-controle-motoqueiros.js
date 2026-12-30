'use strict';
// Gestão: controle mensal dos motoqueiros (meta de R$ 48 mil/mês em postes levantados), compensação, medição,
// alertas e sugestão de despacho por chave (T1+T2 primeiro, T3 da mesma chave completando).
(()=>{
 const K=window.CampoControleMotoqueiros,C=window.CampoPotencialMO,$=id=>document.getElementById(id);
 if(!K||!C||typeof GestaoMulti==='undefined')return;
 const KEY='arbora.gestao.controle.motoqueiros';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=(v,d=0)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(v||0);
 const brl=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(v||0);
 const pct=(a,b)=>b?num(100*a/b,1)+'%':'—';
 const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco'}),dayCache=new Map();
 // Cada data é convertida uma vez: são milhares de cadastros a cada atualização.
 const localDay=value=>{if(!value)return dayFormat.format(new Date());let day=dayCache.get(value);if(day===undefined)dayCache.set(value,day=dayFormat.format(new Date(value)));return day;};
 const br=day=>day?day.split('-').reverse().join('/'):'';
 const stored=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch{return {};}})();
 const D=K.DEFAULTS;
 const panel=document.createElement('article');panel.id='controleMotoqueiros';panel.className='panel coverage-projection';
 panel.innerHTML=`<div class="panel-head"><div><span class="eyebrow">CONTROLE MENSAL DOS MOTOQUEIROS · MEDIÇÃO E DESPACHO</span><h3>Meta do mês × realizado (postes, US e R$)</h3></div><span id="cmUpdated" class="small"></span></div>
 <p class="small">Conta cada poste uma vez: primeiro cadastro de árvore do motoqueiro no poste ou "não existe mais" confirmado com GPS no local. "Existe, falta cadastrar" e "não consegui ver" não contam até serem resolvidos. O que faltar num mês fechado é repartido nos meses seguintes (compensação).</p>
 <div class="coverage-filters"><label>Mês de referência<select id="cmMonth"></select></label><label>Motoqueiros<select id="cmPeople"></select></label>
  <label>Medir<select id="cmScope"><option value="todos">Todos os postes levantados</option><option value="poda">Só pontos de poda</option></select></label></div>
 <details id="cmParams"><summary>Parâmetros do contrato</summary><div class="coverage-filters">
  <label>Início<input id="cmStart" type="date"></label><label>Meses<input id="cmMonths" type="number" min="1" max="24" step="1"></label>
  <label>Valor por mês (R$)<input id="cmMonthly" type="number" min="0" step="100"></label><label>US por poste<input id="cmUsPost" type="number" min="0" step="0.01"></label>
  <label>Valor da US (R$)<input id="cmUsValue" type="number" min="0" step="0.01"></label><label>Meta T1+T2 por mês (separe por vírgula)<input id="cmT12"></label>
  <label>Feriados (dd/mm/aaaa, vírgula)<input id="cmHolidays"></label><label>Alerta: mínimo postes/dia por motoqueiro<input id="cmMin" type="number" min="1" step="1"></label></div>
  <button type="button" id="cmDefaults" class="secondary">Voltar ao padrão combinado</button></details>
 <div id="cmAlerts"></div>
 <div id="cmSummary" class="coverage-summary"></div>
 <h4>Mês a mês (com compensação)</h4><div id="cmMonthsTable" class="table-wrap"></div>
 <h4>Por motoqueiro · <span id="cmMonthLabel"></span></h4><div id="cmPeopleTable" class="table-wrap"></div>
 <h4>Por semana · <span id="cmWeekLabel"></span></h4><div id="cmWeeks" class="table-wrap"></div>
 <div class="vera-progress-actions"><button type="button" id="cmCsv">Baixar medição do mês (CSV)</button><button type="button" id="cmReload">Atualizar</button></div>
 <h4>Sugestão de despacho</h4>
 <p class="small">Monta rotas de ~1 dia por chave: pontos ainda sem levantamento (e os "não consegui ver" para retorno), T1 e T2 primeiro, T3 da mesma chave completando, sem repetir ponto que já está em rota aberta. Você confere e atribui no planejador de rotas.</p>
 <div class="coverage-filters"><label>Início<input id="cmSugStart" type="date"></label><label>Dias úteis<input id="cmSugDays" type="number" min="1" max="30" step="1" value="5"></label>
  <label>Pontos por dia por motoqueiro<input id="cmSugPerDay" type="number" min="1" max="200" step="1"></label><label>Polo<select id="cmSugPole"></select></label><label>Cidade<select id="cmSugTown"></select></label>
  <label class="map-check"><input id="cmSugT3" type="checkbox" checked> Completar com T3 da mesma chave</label></div>
 <div class="vera-progress-actions"><button type="button" id="cmSuggest" class="primary">Sugerir despacho</button><button type="button" id="cmSugCsv">Baixar sugestão (CSV)</button></div>
 <div id="cmSuggestion" class="table-wrap"></div><p id="cmNote" class="small" role="status"></p>`;
 ($('potencialMO')||$('coverageProjection')||$('veraProgress'))?.after(panel);
 const people=GestaoMulti.mount($('cmPeople'),'Motoqueiros','Escolha os motoqueiros');
 const sugPole=GestaoMulti.mount($('cmSugPole'),'Polo','Todos os polos'),sugTown=GestaoMulti.mount($('cmSugTown'),'Cidade','Todas as cidades');
 const picked=id=>[...$(id).selectedOptions].map(o=>o.value).filter(Boolean);
 function config(){
  const holidays=String($('cmHolidays').value||'').split(/[\s,;]+/).map(v=>{const m=v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:'';}).filter(Boolean);
  return {start:$('cmStart').value||D.start,months:Math.max(1,Number($('cmMonths').value)||D.months),monthly:Number($('cmMonthly').value)||D.monthly,
   usPerPost:Number($('cmUsPost').value)||D.usPerPost,usValue:Number($('cmUsValue').value)||D.usValue,t12:String($('cmT12').value||'').split(/[\s,;]+/).map(Number).filter(n=>n>=0),
   holidays,minPerDay:Number($('cmMin').value)||D.minPerDay};
 }
 function fill(c){
  $('cmStart').value=c.start;$('cmMonths').value=c.months;$('cmMonthly').value=c.monthly;$('cmUsPost').value=c.usPerPost;$('cmUsValue').value=c.usValue;
  $('cmT12').value=(c.t12||[]).join(', ');$('cmHolidays').value=(c.holidays||[]).map(br).join(', ');$('cmMin').value=c.minPerDay;
 }
 fill({...D,...(stored.config||{})});
 if(stored.scope)$('cmScope').value=stored.scope;
 function persist(){try{localStorage.setItem(KEY,JSON.stringify({config:config(),scope:$('cmScope').value,people:picked('cmPeople'),month:$('cmMonth').value}));}catch{}}
 // ---------- dados ----------
 let suggestion=null,actorsKnown='';
 function data(){
  const b=window.GestaoVeraBridge,A=window.GestaoPruningAnswers,L=window.GestaoPotencialLive;
  if(!b?.pruning||!b?.mapped){b?.loadPruning?.();return null;}
  if(L&&!L.records&&!L.error)L.load();
  if(A&&!A.loaded)A.load?.();
  const answers=A?.answers||new Map();
  const points=C.points(b.pruning.rows||[],b.mapped.trees,b.mapped.complete,C.blockMunicipalities(b.park?.totals||[]),answers).filter(p=>p.post);
  return {points,answers,records:L?.records||null,liveError:L?.error||'',store:A};
 }
 function actorsFrom(records,answers){
  const set=new Set();
  for(const r of records||[]){const a=String(r.actor||'').trim();if(a&&!/^(administrador|levantamento)/i.test(a))set.add(a);}
  for(const a of answers?.values?.()||[])if(a.actorName)set.add(a.actorName);
  return [...set].sort((a,b)=>a.localeCompare(b,'pt-BR'));
 }
 function routeStatus(store,points){
  // passou sem resposta / não verificado / existe sem cadastro por motoqueiro; postes em rota aberta (para não repetir no despacho)
  const routes=new Map((store?.routes||[]).map(r=>[r.id,r])),busy=new Set(),byPerson=new Map(),pointBy=new Map(points.map(p=>[p.post,p]));
  const bump=(name,key)=>{if(!name)return;if(!byPerson.has(name))byPerson.set(name,{passou:0,nao_verificado:0,existe:0});byPerson.get(name)[key]++;};
  for(const [post,ids] of store?.routePosts||[]){
   const rs=ids.map(id=>routes.get(id)).filter(Boolean),p=pointBy.get(post);
   if(rs.some(r=>!r.closed))busy.add(post);
   if(!p)continue;
   const closed=rs.filter(r=>r.closed);
   if(closed.length&&!p.answer&&!(p.mapped>0))bump(closed[0].assigneeName,'passou');
  }
  for(const p of points){
   if(p.answer?.answer==='nao_verificado')bump(p.answer.actorName,'nao_verificado');
   if(p.answer?.answer==='existe'&&!(p.mapped>0))bump(p.answer.actorName,'existe');
  }
  return {busy,byPerson};
 }
 // ---------- tela ----------
 const tile=(label,value,note='',hi=false)=>`<div${hi?' class="destaque"':''}><span>${esc(label)}</span><strong>${value}</strong>${note?`<span>${note}</span>`:''}</div>`;
 const STATUS={cumprido:'✅ cumprido',abaixo:'⚠ abaixo','no ritmo':'🟢 no ritmo',atrasado:'🔴 atrasado','a iniciar':'⏳ a iniciar'};
 let last=null;
 function render(){
  if(!window.CampoControl?.authorized?.()){$('cmNote').textContent='Entre como administrador.';return;}
  const d=data();
  if(!d){$('cmNote').textContent='Carregando pontos MO PODA…';return;}
  const actorsAll=actorsFrom(d.records,d.answers),sig=actorsAll.join('|');
  if(sig!==actorsKnown){
   actorsKnown=sig;
   let keep=picked('cmPeople');if(!keep.length)keep=(stored.people||actorsAll.filter(a=>/LUCIVALDO|HERLEN/i.test(a))).filter(a=>actorsAll.includes(a));
   people.set(actorsAll.map(a=>[a,a]),keep);
   const poles=[...new Set(d.points.map(p=>p.pole).filter(Boolean))].sort(),towns=[...new Set(d.points.map(p=>p.municipality).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
   sugPole.set(poles.map(v=>[v,v]),picked('cmSugPole'));sugTown.set(towns.map(v=>[v,v]),picked('cmSugTown'));
  }
  const actors=picked('cmPeople'),cfg=config(),planned=K.plan(cfg),today=localDay();
  const last0=planned.months.at(-1);
  if(!$('cmMonth').options.length||$('cmMonth').dataset.sig!==planned.months.map(m=>m.key).join()){
   const want=$('cmMonth').value||stored.month;$('cmMonth').dataset.sig=planned.months.map(m=>m.key).join();
   $('cmMonth').replaceChildren(...planned.months.map(m=>new Option(m.label,m.key)));
   const cur=planned.months.find(m=>today>=m.start&&today<=m.end)||planned.months.find(m=>today<m.start)||last0;
   $('cmMonth').value=planned.months.some(m=>m.key===want)?want:cur.key;
  }
  const measured=d.records?K.measure({records:d.records,answers:[...d.answers.values()],points:d.points,actors,start:planned.months[0].start,end:last0.end,dayOf:localDay,postId:C.postId,onlyPruning:$('cmScope').value==='poda'}):[];
  const ctl=K.control(planned,measured,today,actors),row=ctl.rows.find(r=>r.key===$('cmMonth').value)||ctl.rows[0];
  const status=routeStatus(d.store,d.points);
  last={planned,measured,ctl,row,points:d.points,status,actors,cfg};
  const n=Math.max(1,actors.length),perPost=planned.perPost;
  const pend=[...status.byPerson.entries()].filter(([name])=>!actors.length||actors.some(a=>K.sameActor(a,name))).reduce((s,[,v])=>({passou:s.passou+v.passou,nv:s.nv+v.nao_verificado,ex:s.ex+v.existe}),{passou:0,nv:0,ex:0});
  // alertas
  const alerts=[];
  if(!d.records)alerts.push(d.liveError?'Não foi possível carregar os cadastros: '+d.liveError:'Carregando os cadastros do campo…');
  if(!actors.length)alerts.push('Escolha os motoqueiros no filtro para medir.');
  if(row.current&&row.status==='atrasado')alerts.push(`<b>${esc(row.label)} atrasado:</b> no ritmo atual fecha ~${num(row.projection)} de ${num(row.target)} postes (${brl(row.projection*perPost)} de ${brl(row.target*perPost)}). Para fechar precisa de <b>${num(Math.ceil(row.needPerDay))} postes/dia por motoqueiro</b> nos ${num(row.left)} dias úteis que restam.`);
  if(ctl.carried>0)alerts.push(`Saldo a compensar dos meses fechados: <b>${num(ctl.carried)} postes (${brl(ctl.carried*perPost)})</b>, já repartido na meta dos próximos meses.`);
  if(row.current)for(const [name,p] of row.people){const days=p.days.size;if(days>=3&&p.total/days<cfg.minPerDay)alerts.push(`${esc(name)}: ${num(p.total/days,1)} postes/dia no mês, abaixo do mínimo de ${num(cfg.minPerDay)}.`);}
  if(row.current&&row.elapsed>=3)for(const a of actors)if(!row.people.has(a))alerts.push(`${esc(a)}: nenhum poste medido em ${esc(row.label)} até agora.`);
  if(pend.passou)alerts.push(`${num(pend.passou)} ponto(s) de poda passaram sem resposta em rotas encerradas — voltar nesses pontos.`);
  if(pend.ex)alerts.push(`${num(pend.ex)} ponto(s) confirmados com árvore ainda sem cadastro — não entram na medição até cadastrar.`);
  $('cmAlerts').innerHTML=alerts.length?'<ul class="small" style="background:#fff3e0;color:#5d3200;border-radius:8px;padding:8px 8px 8px 26px;margin:8px 0">'+alerts.map(a=>`<li>${a}</li>`).join('')+'</ul>':'<p class="small">✅ Sem alertas para o mês.</p>';
  // resumo do mês
  $('cmSummary').innerHTML=[
   tile('Meta do mês'+(row.target!==row.meta?' (com compensação)':''),num(row.target)+' postes',`${num(row.target*cfg.usPerPost,1)} US · ${brl(row.target*perPost)}${row.target!==row.meta?` · meta base ${num(row.meta)}`:''}`),
   tile('Realizado',num(row.done)+' postes',`${num(row.us,1)} US · <b>${brl(row.value)}</b> · ${pct(row.done,row.target)} da meta`,true),
   tile('Falta',num(row.missing)+' postes',`${brl(row.missing*perPost)} para fechar ${brl(row.target*perPost)}`),
   tile('Situação',STATUS[row.status]||row.status,row.current?`projeção ${num(row.projection)} postes (${brl(row.projection*perPost)})`:row.closed?'mês fechado':'mês ainda não começou'),
   tile('Ritmo necessário',num(Math.ceil(row.needPerDay||row.target/Math.max(1,row.workdays)/n))+' /dia',`por motoqueiro · ${num(row.left)} de ${num(row.workdays)} dias úteis restantes`),
   tile('Ritmo atual',row.elapsed?num(row.pace/n,1)+' /dia':'—',`por motoqueiro · ${num(row.elapsed)} dias úteis decorridos`),
   tile('Composição',`${num(row.t12Done)} · ${num(row.t3Done)} · ${num(row.outroDone)}`,`T1+T2 (meta ${num(row.t12)}) · T3 · outros postes`),
   tile('Pendências de campo',`${num(pend.passou)} · ${num(pend.nv)} · ${num(pend.ex)}`,'passou sem resposta · não consegui ver · existe sem cadastro')
  ].join('');
  // meses
  $('cmMonthsTable').innerHTML='<table><thead><tr><th>Mês</th><th>Dias úteis</th><th>Meta base</th><th>Compensação</th><th>Meta</th><th>T1+T2 / T3 / outros</th><th>Realizado</th><th>US</th><th>R$</th><th>%</th><th>Situação</th></tr></thead><tbody>'+
   ctl.rows.map(r=>`<tr${r.key===row.key?' style="font-weight:600"':''}><td>${esc(r.label)}</td><td>${num(r.workdays)}</td><td>${num(r.meta)}</td><td>${r.target-r.meta?(r.target>r.meta?'+':'')+num(r.target-r.meta):'—'}</td><td>${num(r.target)}</td><td>${num(r.t12Done)} / ${num(r.t3Done)} / ${num(r.outroDone)}</td><td>${num(r.done)}</td><td>${num(r.us,1)}</td><td>${brl(r.value)}</td><td>${pct(r.done,r.target)}</td><td>${esc(STATUS[r.status]||r.status)}</td></tr>`).join('')+
   `<tr><td><b>Total</b></td><td>${num(ctl.rows.reduce((s,r)=>s+r.workdays,0))}</td><td>${num(ctl.rows.reduce((s,r)=>s+r.meta,0))}</td><td></td><td></td><td></td><td><b>${num(measured.length)}</b></td><td>${num(measured.length*cfg.usPerPost,1)}</td><td><b>${brl(measured.length*perPost)}</b></td><td>${pct(measured.length,ctl.rows.reduce((s,r)=>s+r.meta,0))}</td><td></td></tr></tbody></table>`;
  // motoqueiros
  $('cmMonthLabel').textContent=row.label;$('cmWeekLabel').textContent=row.label;
  const share=row.target/n,wd=row.closed?row.workdays:row.elapsed;
  $('cmPeopleTable').innerHTML=actors.length?'<table><thead><tr><th>Motoqueiro</th><th>Meta individual</th><th>Realizado</th><th>%</th><th>R$</th><th>Dias com produção</th><th>Postes/dia</th><th>Dias úteis sem produção</th><th>T1+T2 / T3 / outros</th><th>Passou sem resposta</th><th>Não consegui ver</th><th>Existe sem cadastro</th></tr></thead><tbody>'+
   actors.map(a=>{const p=row.people.get(a)||{total:0,t12:0,t3:0,outro:0,days:new Set()},x=[...status.byPerson.entries()].find(([k])=>K.sameActor(a,k))?.[1]||{passou:0,nao_verificado:0,existe:0};
    const idle=Math.max(0,wd-[...p.days].filter(day=>K.isWorkday(day,planned.holidays)).length);
    return `<tr><td>${esc(a)}</td><td>${num(share)}</td><td>${num(p.total)}</td><td>${pct(p.total,share)}</td><td>${brl(p.total*perPost)}</td><td>${num(p.days.size)}</td><td>${p.days.size?num(p.total/p.days.size,1):'—'}</td><td>${num(idle)}</td><td>${num(p.t12)} / ${num(p.t3)} / ${num(p.outro)}</td><td>${num(x.passou)}</td><td>${num(x.nao_verificado)}</td><td>${num(x.existe)}</td></tr>`;}).join('')+'</tbody></table>':'<p class="small">Escolha os motoqueiros.</p>';
  // semanas
  const ws=K.weeks(row,planned.holidays,measured,actors);
  $('cmWeeks').innerHTML='<table><thead><tr><th>Semana</th><th>Dias úteis</th><th>Meta</th><th>Realizado</th><th>%</th>'+actors.map(a=>`<th>${esc(a.split(' ')[0])}</th>`).join('')+'</tr></thead><tbody>'+
   ws.map(w=>`<tr><td>${esc(br(w.from))} a ${esc(br(w.to))}</td><td>${num(w.workdays)}</td><td>${num(w.target)}</td><td>${num(w.total)}</td><td>${pct(w.total,w.target)}</td>${actors.map(a=>`<td>${num(w.people.get(a)||0)}</td>`).join('')}</tr>`).join('')+'</tbody></table>';
  if(!$('cmSugStart').value){let s=today<planned.months[0].start?planned.months[0].start:K.addDays(today,1);$('cmSugStart').value=K.nthWorkday(s,0,planned.holidays);}
  if(!$('cmSugPerDay').value)$('cmSugPerDay').value=String(Math.max(1,Math.ceil(row.target/Math.max(1,row.workdays)/n)));
  $('cmUpdated').textContent=d.records?`${num(d.records.length)} cadastros · ${num(d.answers.size)} respostas de campo`:'';
  $('cmNote').textContent=d.store?.error||'';
 }
 // ---------- medição ----------
 const cell=v=>{let t=String(v??'');if(/^[=+@-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';};
 function download(rows,name){const url=URL.createObjectURL(new Blob(['﻿'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 $('cmCsv').onclick=()=>{
  if(!last)return;const {row,measured,cfg,planned}=last,list=measured.filter(m=>m.month===row.key),usv=v=>String(v).replace('.',',');
  const rows=[['DATA','MOTOQUEIRO','POSTE','TIPO','ORIGEM','CIDADE','ALIMENTADOR','CHAVE','US','VALOR (R$)']];
  for(const m of list)rows.push([br(m.day),m.actor,m.post,{t12:'Ponto de poda T1/T2',t3:'Ponto de poda T3',outro:'Outro poste'}[m.kind],m.source==='nao_existe'?'Não existe mais (GPS no local)':'Cadastro de árvore',m.municipality,m.feeder,m.block,usv(cfg.usPerPost),usv((planned.perPost).toFixed(2))]);
  rows.push([]);rows.push(['TOTAL',`${list.length} postes`,'','','','','','',usv((list.length*cfg.usPerPost).toFixed(2)),usv((list.length*planned.perPost).toFixed(2))]);
  download(rows,`medicao-motoqueiros-${row.key}.csv`);
 };
 // ---------- sugestão de despacho ----------
 function suggest(){
  if(!last)return;
  const P=new Set(picked('cmSugPole')),T=new Set(picked('cmSugTown'));
  const pts=last.points.filter(p=>(!P.size||P.has(p.pole))&&(!T.size||T.has(p.municipality)));
  suggestion=K.suggest(pts,{actors:last.actors,perDay:Number($('cmSugPerDay').value)||26,days:Number($('cmSugDays').value)||5,includeT3:$('cmSugT3').checked,busy:last.status.busy,start:$('cmSugStart').value});
  const perPost=last.planned.perPost;
  const html=suggestion.people.map(p=>{
   const tot=p.routes.reduce((s,r)=>s+r.points.length,0);
   return `<h5>${esc(p.name)} · ${num(tot)} pontos · ${brl(tot*perPost)}</h5><table><thead><tr><th>Dias</th><th>Cidade</th><th>Alimentador</th><th>Chaves</th><th>T1</th><th>T2</th><th>T3</th><th>Retorno</th><th>Total</th><th>US</th><th></th></tr></thead><tbody>`+
    p.routes.map((r,i)=>`<tr><td>${r.firstDay===r.lastDay?'Dia '+r.firstDay:'Dias '+r.firstDay+'–'+r.lastDay}${r.startDate?' · '+esc(br(r.startDate)):''}${r.overflow?' ⚠':''}</td><td>${esc(r.municipality)}</td><td>${esc(r.feeder)}</td><td>${esc(r.blocks.join(', '))}</td><td>${num(r.t1)}</td><td>${num(r.t2)}</td><td>${num(r.t3)}</td><td>${num(r.retorno)}</td><td><b>${num(r.points.length)}</b></td><td>${num(r.points.length*last.cfg.usPerPost,1)}</td>
     <td><button type="button" class="secondary" data-cm-map="${esc(p.name)}|${i}">Ver no mapa</button> <button type="button" data-cm-plan="${esc(p.name)}|${i}">Preparar no planejador</button></td></tr>`).join('')+'</tbody></table>';
  }).join('');
  $('cmSuggestion').innerHTML=(html||'<p class="small">Nenhum ponto disponível no recorte.</p>')+`<p class="small">${num(suggestion.candidates)} pontos disponíveis no recorte (fora de rota aberta) · ${num(suggestion.routes.reduce((s,r)=>s+r.points.length,0))} sugeridos · ${num(Math.max(0,suggestion.left))} ficam para os próximos despachos.${suggestion.routes.some(r=>r.overflow)?' ⚠ = a rota passa do período escolhido (chave grande); pode dividir ou deixar para o próximo despacho.':''}</p>`;
 }
 function routeOf(key){const [name,i]=key.split('|');return suggestion?.people.find(p=>p.name===name)?.routes[Number(i)]||null;}
 $('cmSuggestion').addEventListener('click',event=>{
  const mapKey=event.target.closest('[data-cm-map]')?.dataset.cmMap,planKey=event.target.closest('[data-cm-plan]')?.dataset.cmPlan;
  const r=routeOf(mapKey||planKey||'');if(!r)return;
  if(mapKey){window.CampoControlMap?.inspectionPendencies?.([],r.points.map(p=>({lat:p.lat,lon:p.lon,pointMapped:false,difference:0,label:`${p.id} · T${p.section||'?'} · MO ${p.mo} · ${p.feeder} / ${p.block}`})));$('mapFrame')?.scrollIntoView({block:'center'});return;}
  const name=planKey.split('|')[0],plan=$('routePlan'),nf=$('routeNetworkForm'),pf=$('routePlanForm');
  if(!plan||!nf||!pf){$('cmNote').textContent='Planejador de rotas não encontrado nesta página.';return;}
  plan.open=true;
  nf.elements.feeder.value=r.feeder;nf.elements.blocks.value=r.blocks.join('\n');
  for(const box of nf.querySelectorAll('input[name="sections"]'))box.checked=r.sections.includes(box.value);
  if(nf.elements.zone)nf.elements.zone.value='';if(nf.elements.mapArea)nf.elements.mapArea.checked=false;
  nf.requestSubmit?nf.requestSubmit():nf.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
  pf.elements.name.value=`PODA ${r.feeder} ${r.blocks.slice(0,4).join('/')}${r.blocks.length>4?'…':''} · ${name.split(' ')[0]}`.slice(0,100);
  const opt=[...pf.elements.assignee.options].find(o=>o.value&&K.sameActor(o.textContent,name));
  if(opt){pf.elements.assignee.value=opt.value;pf.elements.assignee.dispatchEvent(new Event('change',{bubbles:true}));}
  if(r.startDate&&pf.elements.planStart){pf.elements.planStart.value=r.startDate;pf.elements.planStart.dispatchEvent(new Event('change',{bubbles:true}));}
  $('routePlanner')?.scrollIntoView({block:'start'});
  $('cmNote').textContent=`Planejador preenchido para ${name} (${r.feeder} · ${r.blocks.join(', ')}). Confira os vãos, clique em "Usar todos os vãos no plano" e depois em "Atribuir rota".${opt?'':' Escolha o inspetor na lista: não achei o nome automaticamente.'}`;
 });
 $('cmSuggest').onclick=()=>{render();suggest();};
 $('cmSugCsv').onclick=()=>{
  if(!suggestion)suggest();if(!suggestion)return;
  const rows=[['MOTOQUEIRO','DIAS','INÍCIO','CIDADE','ALIMENTADOR','CHAVE','POSTE','TRECHO','MO','RETORNO','LATITUDE','LONGITUDE']];
  for(const p of suggestion.people)for(const r of p.routes)for(const x of r.points)rows.push([p.name,r.firstDay===r.lastDay?r.firstDay:r.firstDay+'-'+r.lastDay,br(r.startDate),r.municipality,r.feeder,x.block,x.id,'T'+(x.section||'?'),x.mo,x.answer?.answer==='nao_verificado'?'sim':'',x.lat,x.lon]);
  download(rows,'sugestao-despacho-motoqueiros.csv');
 };
 $('cmDefaults').onclick=()=>{fill(D);persist();render();};
 $('cmReload').onclick=()=>{actorsKnown='';window.GestaoPotencialLive?.load?.(true);window.GestaoPruningAnswers?.load?.(true);window.GestaoVeraBridge?.loadPruning?.(true);};
 panel.addEventListener('change',event=>{if(event.target.closest('#cmSuggestion'))return;persist();render();});
 for(const ev of ['gestao-vera-data','gestao-live-data'])window.addEventListener(ev,()=>{if(!onScreen)return;clearTimeout(panel._t);panel._t=setTimeout(render,150);});
 window.addEventListener('campo-control-logout',()=>{last=null;suggestion=null;actorsKnown='';for(const id of ['cmSummary','cmMonthsTable','cmPeopleTable','cmWeeks','cmSuggestion','cmAlerts'])$(id).innerHTML='';});
 let onScreen=false;
 new IntersectionObserver(entries=>{onScreen=entries.at(-1).isIntersecting;if(onScreen)render();},{rootMargin:'300px'}).observe(panel);
})();
