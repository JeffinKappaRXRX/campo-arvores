'use strict';
(()=>{
 const C=CampoCoverageProjectionCore,$=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),fmt=(value,digits=1)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(value)||0),day=value=>value?value.split('-').reverse().join('/'):'—';
 const panel=document.createElement('article');panel.id='coverageProjection';panel.className='panel coverage-projection';panel.innerHTML=`
 <div class="panel-head"><div><span class="eyebrow">PROJEÇÃO DE COBERTURA</span><h3>Quando a equipe conclui a rede</h3></div><span id="coverageProjectionUpdated" class="small">Aguardando dados</span></div>
 <p class="small">Ritmo calculado pelos quilômetros de rede confirmados nas rotas. A capacidade da equipe soma os ritmos individuais quando os inspetores trabalham em paralelo.</p>
 <p class="small"><strong>Multifiltros:</strong> selecione um ou mais inspetores/técnicos, polos, municípios, trechos e anos. Sem ano marcado, a visão é global.</p>
 <div class="coverage-filters">
  <label>Inspetores e técnicos<select id="coverageInspectors"></select></label>
  <label>Polo<select id="coveragePole"></select></label>
  <label>Município<select id="coverageMunicipality"></select></label>
  <label>Trechos<select id="coverageSectionFilter"></select></label>
  <label>Ano do histórico<select id="coverageYears"></select></label>
  <label>Base do ritmo<select id="coverageMode"><option value="daily">Média diária observada</option><option value="hourly">Km/h × jornada simulada</option></select></label>
  <label>Horas por dia<input id="coverageHours" type="number" min="1" max="16" step="0.5" value="8"></label>
  <label>Dias de trabalho por semana<select id="coverageWeek"><option value="5">5 · segunda a sexta</option><option value="6">6 · segunda a sábado</option><option value="7">7 · todos os dias</option></select></label>
  <label>Início da projeção<input id="coverageStart" type="date"></label>
  <label>Projetar sobre<select id="coverageTarget"><option value="remaining">Saldo que falta vistoriar</option><option value="total">Toda a rede desde o início</option></select></label>
  <label class="coverage-toggle"><input id="coverageAreaHistory" type="checkbox"> Calcular ritmo somente com trabalhos dos polos e municípios filtrados</label>
 </div>
 <div id="coverageSummary" class="coverage-summary"></div>
 <div id="coveragePeople" class="table-wrap"></div>
 <div id="coverageSections" class="table-wrap"></div>
 <p id="coverageProjectionNote" class="small" role="status"></p>`;
 ($('routeKpis')||$('veraProgress')).after(panel);
 let model=null,technicians=[],defaultsApplied=false;
 const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Rio_Branco',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 $('coverageStart').value=localDay();
 function saved(){try{return JSON.parse(localStorage.getItem('arbora.coverage.projection')||'{}');}catch{return {};}}
 const stored=saved(),selected=new Set(stored.selected||[]),selectedPoles=new Set(stored.poles||[]),selectedMunicipalities=new Set(stored.municipalities||(stored.municipality?[stored.municipality]:[])),selectedSections=new Set(stored.sections||['1','2']),selectedYears=new Set(stored.years||[]);
 const inspectorMulti=GestaoMulti.mount($('coverageInspectors'),'Inspetores e técnicos','Todos os técnicos');
 const poleMulti=GestaoMulti.mount($('coveragePole'),'Polo','Todos os polos');
 const municipalityMulti=GestaoMulti.mount($('coverageMunicipality'),'Município','Todos os municípios');
 const sectionMulti=GestaoMulti.mount($('coverageSectionFilter'),'Trechos','Todos os trechos');
 const yearMulti=GestaoMulti.mount($('coverageYears'),'Ano do histórico','Global · todos os anos');
 function persist(){try{localStorage.setItem('arbora.coverage.projection',JSON.stringify({selected:[...selected],poles:[...selectedPoles],municipalities:[...selectedMunicipalities],years:[...selectedYears],mode:$('coverageMode').value,hours:$('coverageHours').value,week:$('coverageWeek').value,start:$('coverageStart').value,target:$('coverageTarget').value,areaHistory:$('coverageAreaHistory').checked,sections:[...selectedSections]}));}catch{}}
 function applySaved(){
  const value=stored;
  for(const id of ['coverageMode','coverageHours','coverageWeek','coverageStart','coverageTarget'])if(value[id.replace('coverage','').replace(/^./,c=>c.toLowerCase())]!=null)$(id).value=value[id.replace('coverage','').replace(/^./,c=>c.toLowerCase())];
  if(value.areaHistory!=null)$('coverageAreaHistory').checked=Boolean(value.areaHistory);
 }
 applySaved();
 function renderOptions(){
  const options=C.inspectorOptions(model?.snapshot,technicians),available=new Set(options.map(item=>item.id));
  for(const id of [...selected])if(!available.has(id))selected.delete(id);
  if(!defaultsApplied&&options.length&&!selected.size){for(const option of options)if(/LUCIVALDO|HERLEN/.test(C.normalize(option.name)))selected.add(option.id);if(!selected.size)for(const option of options.filter(item=>item.inspector).slice(0,2))selected.add(option.id);defaultsApplied=true;}
  inspectorMulti.set(options.map(option=>[option.id,option.name+(option.inspector?' · inspetor':option.routes?' · com rota':' · técnico')]),[...selected]);
  const poles=C.poles(model?.coverage),poleAvailable=new Set(poles);for(const value of [...selectedPoles])if(!poleAvailable.has(value))selectedPoles.delete(value);poleMulti.set(poles.map(value=>[value,value]),[...selectedPoles]);
  const municipalities=C.municipalities(model?.coverage,[...selectedPoles]),municipalityAvailable=new Set(municipalities);for(const value of [...selectedMunicipalities])if(!municipalityAvailable.has(value))selectedMunicipalities.delete(value);municipalityMulti.set(municipalities.map(value=>[value,value]),[...selectedMunicipalities]);
  sectionMulti.set([['1','T1'],['2','T2'],['3','T3']],[...selectedSections]);
  const years=C.years(model?.snapshot),yearAvailable=new Set(years);for(const value of [...selectedYears])if(!yearAvailable.has(value))selectedYears.delete(value);yearMulti.set(years.map(value=>[value,value]),[...selectedYears]);
 }
 function table(target,headers,rows){target.innerHTML=rows.length?'<table><thead><tr>'+headers.map(value=>'<th>'+value+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+value+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p class="small">Sem dados suficientes neste recorte.</p>';}
 function render(){
  if(!model){$('coverageProjectionNote').textContent='Aguardando o histórico VERA, o cadastro de vãos e as rotas confirmadas.';return;}
  const sections=[...selectedSections],poles=[...selectedPoles],municipalities=[...selectedMunicipalities],years=[...selectedYears];
  const people=C.profiles(model.snapshot,[...selected],{sections,poles,municipalities,years,people:technicians,areaOnly:$('coverageAreaHistory').checked,until:localDay()});
  const network=C.network(model.coverage,{poles,municipalities},sections),result=C.estimate(network,people,{mode:$('coverageMode').value,hoursPerDay:Number($('coverageHours').value),target:$('coverageTarget').value,start:$('coverageStart').value,daysPerWeek:Number($('coverageWeek').value)});
  const total=network.reduce((sum,row)=>sum+row.total,0)/1000,done=network.reduce((sum,row)=>sum+row.done,0)/1000,pending=network.reduce((sum,row)=>sum+row.pending,0)/1000;
  $('coverageSummary').innerHTML=[['Rede no recorte',fmt(total,2)+' km'],['Já coberta',fmt(done,2)+' km'],['Saldo',fmt(pending,2)+' km'],['Média individual',fmt(result.meanIndividual,2)+' km/dia'],['Capacidade da equipe',fmt(result.capacity,2)+' km/dia'],['Previsão final',result.endDate?day(result.endDate):'Sem base']].map(([label,value])=>'<div><span>'+label+'</span><strong>'+value+'</strong></div>').join('');
  table($('coveragePeople'),['Inspetor','Rede confirmada','Dias com trabalho','Horas medidas','Média diária','Km/h'],people.map(person=>[esc(person.name),fmt(person.km,2)+' km',String(person.days),fmt(person.hours,1)+' h',fmt(person.meanDaily,2)+' km/dia',person.kmPerHour?fmt(person.kmPerHour,2):'—']));
  table($('coverageSections'),['Trecho','Rede total','Já coberta','Saldo','Dias úteis estimados','Data final'],result.rows.map(row=>['T'+row.section,fmt(row.total/1000,2)+' km',fmt(row.done/1000,2)+' km',fmt(row.pending/1000,2)+' km',row.days==null?'—':fmt(row.days,1),row.endDate?day(row.endDate):'—']).concat(result.rows.length>1?[[sections.sort().map(value=>'T'+value).join(' + '),fmt(total,2)+' km',fmt(done,2)+' km',fmt(pending,2)+' km',result.days==null?'—':fmt(result.days,1),result.endDate?'<strong>'+day(result.endDate)+'</strong>':'—']]:[]));
  $('coverageProjectionUpdated').textContent='Dados até '+day(localDay());
  $('coverageProjectionNote').textContent=!sections.length?'Selecione ao menos um trecho.':!selected.size?'Selecione Lucivaldo, Herlen ou outros inspetores/técnicos.':!result.capacity?'Os profissionais selecionados ainda não têm quilômetros confirmados suficientes neste histórico.':'Previsão baseada em '+people.reduce((sum,p)=>sum+p.days,0)+' dias-técnico'+(years.length?' nos anos '+years.sort().join(', '):' em todo o histórico')+'. Considera trabalho em paralelo, sem feriados; chuva, deslocamentos e mudanças de equipe podem alterar a data.';
  $('coverageHours').disabled=$('coverageMode').value!=='hourly';persist();
 }
 $('coverageInspectors').addEventListener('change',()=>{selected.clear();for(const value of GestaoMulti.selected($('coverageInspectors')))selected.add(value);render();});
 $('coveragePole').addEventListener('change',()=>{selectedPoles.clear();for(const value of GestaoMulti.selected($('coveragePole')))selectedPoles.add(value);renderOptions();render();});
 $('coverageMunicipality').addEventListener('change',()=>{selectedMunicipalities.clear();for(const value of GestaoMulti.selected($('coverageMunicipality')))selectedMunicipalities.add(value);render();});
 $('coverageSectionFilter').addEventListener('change',()=>{selectedSections.clear();for(const value of GestaoMulti.selected($('coverageSectionFilter')))selectedSections.add(value);render();});
 $('coverageYears').addEventListener('change',()=>{selectedYears.clear();for(const value of GestaoMulti.selected($('coverageYears')))selectedYears.add(value);render();});
 for(const id of ['coverageMode','coverageHours','coverageWeek','coverageStart','coverageTarget','coverageAreaHistory'])$(id).addEventListener('change',render);
 async function loadTechnicians(){
  try{
   const response=await window.CampoControl.api('/api/admin/gerencial/inspetores'),enabled=new Set((response.enabled||[]).map(person=>person.id));
   technicians=(response.accounts||[]).map(person=>({id:person.id,name:person.name||person.email||person.id,inspector:enabled.has(person.id)}));
   if(model){renderOptions();render();}
  }catch{}
 }
 window.CampoCoverageProjection={update(data){model=data;renderOptions();render();void loadTechnicians();},clear(){model=null;$('coverageSummary').replaceChildren();$('coveragePeople').replaceChildren();$('coverageSections').replaceChildren();$('coverageProjectionNote').textContent='Entre novamente para carregar a projeção.';}};
})();
