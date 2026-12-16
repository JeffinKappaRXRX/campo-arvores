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
  <div style="display:flex;gap:10px;align-items:flex-end"><label style="min-width:200px">Recorte pronto<select id="pgPreset" multiple></select></label><label style="min-width:170px">Trecho<select id="pgSection" multiple></select></label><label style="min-width:170px">Perímetro<select id="pgZone" multiple></select></label><span id="pgUpdated" class="muted"></span></div></div><div id="pgCards" class="cards"></div>`;
 $('filters').before(box);
 // Pré-filtro: T1 + T2 (pontos pactuados). Perímetro livre. A escolha fica salva neste navegador.
 const KEY='arbora.gestao.panorama.geral';
 const saved=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch{return null;}})()||{section:['1','2'],zone:[]};
 // A lista dos filtros múltiplos fora do formulário principal precisa do mesmo visual (caixa pequena + texto ao lado).
 const css=document.createElement('style');css.textContent='#panoramaGeral .msel-lista{display:grid;gap:1px;max-height:260px;overflow:auto}#panoramaGeral .msel-lista label{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:5px;cursor:pointer;font-size:12px;font-weight:500;color:var(--ink);white-space:nowrap}#panoramaGeral .msel-lista label:hover{background:var(--soft)}#panoramaGeral .msel-lista input{width:15px;height:15px;min-height:0;margin:0;flex:none;padding:0}#panoramaGeral .msel-pop input[type=search]{margin:0 0 6px}#panoramaGeral .msel-campo{min-width:170px}';document.head.append(css);
 // Recortes prontos (nada marcado de início): somam os pontos de cada recorte marcado e, quando há algum, valem no lugar de Trecho/Perímetro.
 const PRESETS={t12:{label:'T1+T2 (total)',test:p=>p.section==='1'||p.section==='2'},t3u:{label:'T3 + Urbano',test:p=>p.section==='3'&&/URBAN/i.test(String(p.zone||''))}};
 const multi=typeof GestaoMulti!=='undefined'?{preset:GestaoMulti.mount($('pgPreset'),'Recorte pronto','Nenhum'),section:GestaoMulti.mount($('pgSection'),'Trecho','Todos os trechos'),zone:GestaoMulti.mount($('pgZone'),'Perímetro','Todos os perímetros')}:null;
 let zonesSig='';
 const picked=id=>[...$(id).selectedOptions].map(o=>o.value).filter(Boolean);
 function setupFilters(points){
  if(!multi)return;
  const zones=[...new Set(points.map(p=>String(p.zone||'').trim()).filter(Boolean))].sort(),sig=zones.join('|');
  if(sig===zonesSig)return;
  const first=!zonesSig;zonesSig=sig;
  multi.preset.set(Object.entries(PRESETS).map(([k,v])=>[k,v.label]),first?(saved.preset||[]):picked('pgPreset'));
  multi.section.set([['1','T1'],['2','T2'],['3','T3']],first?saved.section:picked('pgSection'));
  multi.zone.set(zones.map(z=>[z,z]),(first?saved.zone:picked('pgZone')).filter(z=>zones.includes(z)));
 }
 box.addEventListener('change',()=>{try{localStorage.setItem(KEY,JSON.stringify({preset:picked('pgPreset'),section:picked('pgSection'),zone:picked('pgZone')}));}catch{}render();});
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
 let asked=false;
 function render(){
  if(!window.CampoControl?.authorized?.()){box.hidden=true;return;}
  box.hidden=false;
  const b=window.GestaoVeraBridge,A=window.GestaoPruningAnswers,snap=window.CampoParque?.unifiedSnapshot?.();
  if(!asked&&b){asked=true;b.loadPruning?.();b.load?.();if(A&&!A.loaded)A.load?.();}
  const trees=snap?.trees||[],vera=trees.filter(t=>t.origem!==CAMPO).length,novas=trees.length-vera,updates=snap?.mergedIds?.length||0;
  const cards=[];
  cards.push(card('Parque mapeado (base VERA + campo)',trees.length?num(trees.length):'…',
   trees.length?`base VERA ${num(vera)} + ${num(novas+updates)} cadastros do campo (${num(novas)} novos · ${num(updates)} atualizações da base)`:'carregando o parque…'));
  if(!b?.pruning||!b?.mapped){
   cards.push(card('Potencial total (pontos de poda)','…','carregando histórico MO PODA…'));
   $('pgCards').innerHTML=cards.join('');return;
  }
  const all=C.points(b.pruning.rows||[],b.mapped.trees,b.mapped.complete,C.blockMunicipalities(b.park?.totals||[]),A?.answers||null).filter(p=>p.post);
  setupFilters(all);
  const S=new Set(multi?picked('pgSection'):['1','2']),Z=new Set(multi?picked('pgZone'):[]);
  const P=multi?picked('pgPreset').filter(k=>PRESETS[k]):[];
  const points=P.length?all.filter(p=>P.some(k=>PRESETS[k].test(p))):all.filter(p=>(!S.size||S.has(String(p.section)))&&(!Z.size||Z.has(String(p.zone||'').trim())));
  const recorte=P.length?P.map(k=>PRESETS[k].label).join(' + '):[S.size?[...S].sort().map(v=>'T'+v).join('+'):'todos os trechos',Z.size?[...Z].join('+'):''].filter(Boolean).join(' · ');
  for(const id of ['pgSection','pgZone']){const w=$(id)?.closest('.msel-campo');if(w){w.style.opacity=P.length?.45:'';w.title=P.length?'Recorte pronto marcado: ele vale no lugar deste filtro':'';}}
  const total=points.length,moTotal=points.reduce((s,p)=>s+p.mo,0);
  const yes=points.filter(p=>p.mapped>0||p.answer?.answer==='existe'),no=points.filter(p=>!(p.mapped>0)&&p.answer?.answer==='nao_existe');
  const resolved=yes.length+no.length,left=points.filter(p=>!(p.mapped>0)&&p.answer?.answer!=='existe'&&p.answer?.answer!=='nao_existe');
  const moLeft=left.reduce((s,p)=>s+p.mo,0),unk=left.filter(p=>p.answer?.answer==='nao_verificado').length;
  const yesField=yes.filter(p=>!(p.mapped>0)).length,treesField=yes.reduce((s,p)=>s+(p.mapped>0?p.mapped:Number(p.answer?.trees)||0),0);
  const fieldAll=points.filter(p=>p.answer?.answer==='existe').length,overlap=fieldAll-yesField;
  cards.push(card(`Pontos pactuados · ${recorte}`,num(total)+' postes',`${num(moTotal)} MO PODA no histórico deste recorte`));
  cards.push(card('Falta detectar',num(left.length)+' postes',`${pct(left.length,total)} do potencial · ${num(moLeft)} MO${unk?` · ${num(unk)} para voltar`:''}`));
  cards.push(card('Avanço da confirmação',pct(resolved,total),`${num(resolved)} de ${num(total)} pontos resolvidos (cadastro no poste ou resposta do campo)`));
  cards.push(card('Existe de fato — SIM',`${num(yes.length)} <span style="font-size:15px">(${pct(yes.length,resolved)})</span>`,`${num(treesField)} árvores · ${num(yes.length-yesField)} com árvore cadastrada no poste${overlap?` (${num(overlap)} deles também confirmados no campo)`:''} + ${num(yesField)} só confirmados no campo · cada poste conta 1 vez`));
  cards.push(card('Não existe mais — NÃO',`${num(no.length)} <span style="font-size:15px">(${pct(no.length,resolved)})</span>`,'confirmados com GPS no local do poste'));
  $('pgCards').innerHTML=cards.join('');
  $('pgUpdated').textContent=A?.at?'confirmações lidas às '+A.at.toLocaleTimeString('pt-BR',{timeZone:'America/Rio_Branco'})+' · atualiza sozinho':'';
 }
 let t=0;const later=()=>{clearTimeout(t);t=setTimeout(render,200);};
 for(const ev of ['gestao-vera-data','gestao-live-data'])window.addEventListener(ev,later);
 window.addEventListener('campo-control-logout',()=>{asked=false;$('pgCards').innerHTML='';box.hidden=true;});
 setInterval(()=>{if(!document.hidden)render();},15000);
 setTimeout(render,2500);
})();
