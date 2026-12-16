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
 box.innerHTML=`<div class="intro" style="margin-bottom:10px"><div><span class="eyebrow">PAINEL GERAL · VERA × POTENCIAL MO PODA</span></div><span id="pgUpdated" class="muted"></span></div><div id="pgCards" class="cards"></div>`;
 $('filters').before(box);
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
  const points=C.points(b.pruning.rows||[],b.mapped.trees,b.mapped.complete,C.blockMunicipalities(b.park?.totals||[]),A?.answers||null).filter(p=>p.post);
  const total=points.length,moTotal=points.reduce((s,p)=>s+p.mo,0);
  const yes=points.filter(p=>p.mapped>0||p.answer?.answer==='existe'),no=points.filter(p=>!(p.mapped>0)&&p.answer?.answer==='nao_existe');
  const resolved=yes.length+no.length,left=points.filter(p=>!(p.mapped>0)&&p.answer?.answer!=='existe'&&p.answer?.answer!=='nao_existe');
  const moLeft=left.reduce((s,p)=>s+p.mo,0),unk=left.filter(p=>p.answer?.answer==='nao_verificado').length;
  const yesField=yes.filter(p=>!(p.mapped>0)).length,treesField=yes.reduce((s,p)=>s+(p.mapped>0?p.mapped:Number(p.answer?.trees)||0),0);
  cards.push(card('Potencial total (pontos de poda)',num(total)+' postes',`${num(moTotal)} MO PODA no histórico`));
  cards.push(card('Falta detectar',num(left.length)+' postes',`${pct(left.length,total)} do potencial · ${num(moLeft)} MO${unk?` · ${num(unk)} para voltar`:''}`));
  cards.push(card('Avanço da confirmação',pct(resolved,total),`${num(resolved)} de ${num(total)} pontos resolvidos (cadastro no poste ou resposta do campo)`));
  cards.push(card('Existe de fato — SIM',`${num(yes.length)} <span style="font-size:15px">(${pct(yes.length,resolved)})</span>`,`${num(treesField)} árvores · ${num(yes.length-yesField)} com cadastro no poste + ${num(yesField)} confirmados no campo`));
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
