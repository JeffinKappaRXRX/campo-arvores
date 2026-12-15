'use strict';
(()=>{
 const C=CampoCoverageProjectionCore,$=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),fmt=(value,digits=1)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(value)||0),day=value=>value?value.split('-').reverse().join('/'):'—';
 const panel=document.createElement('article');panel.id='coverageProjection';panel.className='panel coverage-projection';panel.innerHTML=`
 <div class="panel-head"><div><span class="eyebrow">PROJEÇÃO DE COBERTURA</span><h3>Quando a equipe conclui a rede</h3></div><span id="coverageProjectionUpdated" class="small">Aguardando dados</span></div>
 <p class="small">Ritmo calculado pelos quilômetros de rede confirmados nas rotas. A capacidade da equipe soma os ritmos individuais quando os inspetores trabalham em paralelo.</p>
 <div class="coverage-filters">
  <fieldset><legend>Inspetores</legend><div id="coverageInspectors" class="coverage-checks"></div></fieldset>
  <label>Polo / município<select id="coverageMunicipality"></select></label>
  <fieldset><legend>Trechos</legend><div class="coverage-checks"><label><input type="checkbox" name="coverageSection" value="1" checked> T1</label><label><input type="checkbox" name="coverageSection" value="2" checked> T2</label><label><input type="checkbox" name="coverageSection" value="3"> T3</label></div></fieldset>
  <label>Histórico usado<select id="coveragePeriod"><option value="all">Tudo que trabalharam</option><option value="365">Últimos 365 dias</option><option value="180">Últimos 180 dias</option><option value="90">Últimos 90 dias</option><option value="30">Últimos 30 dias</option></select></label>
  <label>Base do ritmo<select id="coverageMode"><option value="daily">Média diária observada</option><option value="hourly">Km/h × jornada simulada</option></select></label>
  <label>Horas por dia<input id="coverageHours" type="number" min="1" max="16" step="0.5" value="8"></label>
  <label>Dias de trabalho por semana<select id="coverageWeek"><option value="5">5 · segunda a sexta</option><option value="6">6 · segunda a sábado</option><option value="7">7 · todos os dias</option></select></label>
  <label>Início da projeção<input id="coverageStart" type="date"></label>
  <label>Projetar sobre<select id="coverageTarget"><option value="remaining">Saldo que falta vistoriar</option><option value="total">Toda a rede desde o início</option></select></label>
  <label class="coverage-toggle"><input id="coverageAreaHistory" type="checkbox"> Calcular ritmo somente com trabalhos deste polo</label>
 </div>
 <div id="coverageSummary" class="coverage-summary"></div>
 <div id="coveragePeople" class="table-wrap"></div>
 <div id="coverageSections" class="table-wrap"></div>
 <p id="coverageProjectionNote" class="small" role="status"></p>`;
 ($('routeKpis')||$('veraProgress')).after(panel);
 let model=null,selected=new Set(),defaultsApplied=false;
 const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Rio_Branco',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 $('coverageStart').value=localDay();
 function saved(){try{return JSON.parse(localStorage.getItem('arbora.coverage.projection')||'{}');}catch{return {};}}
 function persist(){try{localStorage.setItem('arbora.coverage.projection',JSON.stringify({selected:[...selected],municipality:$('coverageMunicipality').value,period:$('coveragePeriod').value,mode:$('coverageMode').value,hours:$('coverageHours').value,week:$('coverageWeek').value,start:$('coverageStart').value,target:$('coverageTarget').value,areaHistory:$('coverageAreaHistory').checked,sections:[...document.querySelectorAll('[name=coverageSection]:checked')].map(input=>input.value)}));}catch{}}
 function applySaved(){
  const value=saved();
  for(const id of ['coveragePeriod','coverageMode','coverageHours','coverageWeek','coverageStart','coverageTarget'])if(value[id.replace('coverage','').replace(/^./,c=>c.toLowerCase())]!=null)$(id).value=value[id.replace('coverage','').replace(/^./,c=>c.toLowerCase())];
  if(value.areaHistory!=null)$('coverageAreaHistory').checked=Boolean(value.areaHistory);
  if(Array.isArray(value.sections))document.querySelectorAll('[name=coverageSection]').forEach(input=>input.checked=value.sections.includes(input.value));
  if(Array.isArray(value.selected))selected=new Set(value.selected);
 }
 applySaved();
 const since=period=>{if(period==='all')return '';const date=new Date(localDay()+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-Number(period)+1);return date.toISOString().slice(0,10);};
 function renderOptions(){
  const options=C.inspectorOptions(model?.snapshot),available=new Set(options.map(item=>item.id));
  selected=new Set([...selected].filter(id=>available.has(id)));
  if(!defaultsApplied&&options.length&&!selected.size){for(const option of options)if(/LUCIVALDO|HERLEN/.test(C.normalize(option.name)))selected.add(option.id);defaultsApplied=true;}
  $('coverageInspectors').innerHTML=options.map(option=>`<label><input type="checkbox" value="${esc(option.id)}" ${selected.has(option.id)?'checked':''}> <span>${esc(option.name)}</span></label>`).join('')||'<span class="small">Nenhuma rota confirmada ainda.</span>';
  $('coverageInspectors').querySelectorAll('input').forEach(input=>input.onchange=()=>{input.checked?selected.add(input.value):selected.delete(input.value);render();});
  const municipalities=C.municipalities(model?.coverage),field=$('coverageMunicipality'),previous=field.value||saved().municipality;
  field.replaceChildren(...municipalities.map(name=>new Option(name,name)));
  const rio=municipalities.find(name=>C.normalize(name)==='RIO BRANCO');field.value=municipalities.includes(previous)?previous:rio||municipalities[0]||'';
 }
 function table(target,headers,rows){target.innerHTML=rows.length?'<table><thead><tr>'+headers.map(value=>'<th>'+value+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p class="small">Sem dados suficientes neste recorte.</p>';}
 function render(){
  if(!model){$('coverageProjectionNote').textContent='Aguardando o histórico VERA, o cadastro de vãos e as rotas confirmadas.';return;}
  const sections=[...document.querySelectorAll('[name=coverageSection]:checked')].map(input=>input.value),municipality=$('coverageMunicipality').value,period=$('coveragePeriod').value;
  const people=C.profiles(model.snapshot,[...selected],{sections,municipality,areaOnly:$('coverageAreaHistory').checked,since:since(period),until:localDay()});
  const network=C.network(model.coverage,municipality,sections),result=C.estimate(network,people,{mode:$('coverageMode').value,hoursPerDay:Number($('coverageHours').value),target:$('coverageTarget').value,start:$('coverageStart').value,daysPerWeek:Number($('coverageWeek').value)});
  const total=network.reduce((sum,row)=>sum+row.total,0)/1000,done=network.reduce((sum,row)=>sum+row.done,0)/1000,pending=network.reduce((sum,row)=>sum+row.pending,0)/1000;
  $('coverageSummary').innerHTML=[['Rede no recorte',fmt(total,2)+' km'],['Já coberta',fmt(done,2)+' km'],['Saldo',fmt(pending,2)+' km'],['Média individual',fmt(result.meanIndividual,2)+' km/dia'],['Capacidade da equipe',fmt(result.capacity,2)+' km/dia'],['Previsão final',result.endDate?day(result.endDate):'Sem base']].map(([label,value])=>'<div><span>'+label+'</span><strong>'+value+'</strong></div>').join('');
  table($('coveragePeople'),['Inspetor','Rede confirmada','Dias com trabalho','Horas medidas','Média diária','Km/h'],people.map(person=>[esc(person.name),fmt(person.km,2)+' km',String(person.days),fmt(person.hours,1)+' h',fmt(person.meanDaily,2)+' km/dia',person.kmPerHour?fmt(person.kmPerHour,2):'—']));
  table($('coverageSections'),['Trecho','Rede total','Já coberta','Saldo','Dias úteis estimados','Data final'],result.rows.map(row=>['T'+row.section,fmt(row.total/1000,2)+' km',fmt(row.done/1000,2)+' km',fmt(row.pending/1000,2)+' km',row.days==null?'—':fmt(row.days,1),row.endDate?day(row.endDate):'—']).concat(result.rows.length>1?[[sections.sort().map(value=>'T'+value).join(' + '),fmt(total,2)+' km',fmt(done,2)+' km',fmt(pending,2)+' km',result.days==null?'—':fmt(result.days,1),result.endDate?'<strong>'+day(result.endDate)+'</strong>':'—']]:[]));
  $('coverageProjectionUpdated').textContent='Dados até '+day(localDay());
  $('coverageProjectionNote').textContent=!sections.length?'Selecione ao menos um trecho.':!municipality?'O cadastro de vãos ainda não informa o polo.':!selected.size?'Selecione Lucivaldo, Herlen ou outros inspetores.':!result.capacity?'Os inspetores selecionados ainda não têm quilômetros confirmados suficientes neste histórico.':'Previsão baseada em '+people.reduce((sum,p)=>sum+p.days,0)+' dias-inspetor. Considera trabalho em paralelo, sem feriados; chuva, deslocamentos e mudanças de equipe podem alterar a data.';
  $('coverageHours').disabled=$('coverageMode').value!=='hourly';persist();
 }
 for(const id of ['coverageMunicipality','coveragePeriod','coverageMode','coverageHours','coverageWeek','coverageStart','coverageTarget','coverageAreaHistory'])$(id).addEventListener('change',render);
 document.querySelectorAll('[name=coverageSection]').forEach(input=>input.addEventListener('change',render));
 window.CampoCoverageProjection={update(data){model=data;renderOptions();render();},clear(){model=null;$('coverageSummary').replaceChildren();$('coveragePeople').replaceChildren();$('coverageSections').replaceChildren();$('coverageProjectionNote').textContent='Entre novamente para carregar a projeção.';}};
})();
