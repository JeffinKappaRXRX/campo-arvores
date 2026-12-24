'use strict';
// Pontos de poda esperados na rota do inspetor (app de campo).
// Mostra, de perto, os postes com MO PODA da rota atribuída que ainda precisam de resposta, leva o inspetor
// até o ponto (Próximo ponto, linha guia, distância) e registra: tem árvore (cadastra pelo formulário normal),
// não existe mais (com GPS no local) ou não consegui verificar. Respostas sem internet ficam na fila e sobem depois.
(()=>{
 const $=id=>document.getElementById(id);
 if(typeof L==='undefined'||!$('map'))return;
 const CACHE='arbora.pruning.points.v1',OUTBOX='arbora.pruning.outbox.v1',CHECKLIST='arbora.pruning.checklist.v1',MIN_ZOOM=16,ARRIVE=20,NEARBY=50;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const read=key=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
 const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
 let data=read(CACHE)||{points:[],at:null},outbox=read(OUTBOX)||[],layer=null,renderer=null,guide=null,target=null,arrived=new Set(),timer=0,loading=false,available=true,flushing=false;
 const pointMarkers=new Map();let localAnswerCache=null,localAnswerOperator='';
 const operator=()=>read('campo-account-profile')?.id||'';
 const belongs=item=>!item.operator||item.operator===operator();
 function invalidateLocalAnswers(){localAnswerCache=null;}
 function localAnswers(){
  const current=operator();
  if(!localAnswerCache||current!==localAnswerOperator){localAnswerOperator=current;localAnswerCache=new Map(outbox.filter(belongs).map(item=>[item.post,{...item,pendingSync:true}]));}
  return localAnswerCache;
 }
 const checklistKey=point=>CHECKLIST+':'+operator()+':'+point.post;
 const checkpoint=(point,quantity,ids)=>write(checklistKey(point),{quantity,ids});
 function clearChecklist(point){try{localStorage.removeItem(checklistKey(point));}catch{}}
 function answerOf(point,answers=localAnswers()){return answers.get(point.post)||point.answer||null;}
 function activeRoute(){return window.CampoFieldRouteMap?.current?.()||null;}
 let routeCache;
 function activePoints(){
  const id=activeRoute()?.id;
  if(routeCache&&routeCache.source===data.points&&routeCache.id===id)return routeCache;
  const list=(data.points||[]).filter(point=>point.lat!=null&&(!id||point.routes?.includes(id)));
  return routeCache={source:data.points,id,list,query:CampoMapViewport.points(list,{ordered:true}),answers:null,answered:0};
 }
 function routePoints(){return activePoints().list;}
 function viewportPoints(){return activePoints().query(fieldMap.getBounds().pad(.3));}
 function pending(point,answers=localAnswers()){const a=answerOf(point,answers);return !a||a.answer==='nao_verificado';}
 // ---------- interface ----------
 const bar=document.createElement('div');bar.id='pruningBar';bar.className='pruning-bar';bar.hidden=true;
 bar.innerHTML='<span id="pruningBarText"></span><button type="button" id="pruningNext" class="secondary">➜ Próximo ponto</button>';
 document.querySelector('.map-canvas')?.append(bar);
 if(bar.isConnected){L.DomEvent.disableClickPropagation(bar);L.DomEvent.disableScrollPropagation(bar);}
 const sheet=document.createElement('dialog');sheet.id='pruningSheet';sheet.className='pruning-sheet';document.body.append(sheet);
 const style=document.createElement('style');style.textContent=`
 .pruning-bar{position:absolute;left:8px;right:8px;top:58px;z-index:820;display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 10px;border-radius:10px;background:rgba(12,32,24,.88);color:#eef6f0;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.3)}
 .pruning-bar button{padding:6px 10px;font-size:12px;white-space:nowrap}
 .pruning-legend{display:inline-flex;gap:8px;align-items:center;margin-left:6px;opacity:.9}
 .pruning-legend i{display:inline-block;width:12px;height:12px;vertical-align:-2px}
 .pruning-sheet{max-width:440px;width:calc(100% - 24px);border:0;border-radius:14px;padding:16px}
 .pruning-sheet::backdrop{background:rgba(0,0,0,.45)}
 .pruning-sheet h3{margin:0 0 6px}.pruning-sheet .pruning-actions{display:grid;gap:8px;margin-top:12px}
 .pruning-sheet .pruning-actions button{padding:12px;font-size:15px}
 .pruning-sheet .pruning-yes{background:#1f7a4d;color:#fff}.pruning-sheet .pruning-no{background:#8a2f2f;color:#fff}
 .pruning-sheet .pruning-msg{min-height:1.2em;font-size:13px;margin-top:8px}
 .pruning-count{display:flex;align-items:center;justify-content:center;gap:18px}.pruning-sheet .pruning-count button{width:72px;height:60px;font-size:34px;font-weight:700;padding:0;line-height:1}.pruning-count output{font-size:32px;font-weight:700;min-width:56px;text-align:center}
 .pruning-checklist{display:grid;gap:5px;max-height:min(35dvh,250px);overflow:auto}
 .pruning-tree-option{display:flex;gap:8px;align-items:center;border-bottom:1px solid var(--line,#526760);padding:5px}
 .pruning-tree-option label{display:flex;align-items:center;flex:1;gap:8px;min-width:0;margin:0}
 .pruning-tree-option input[type="checkbox"]{width:22px;height:22px;flex:none;margin:0}
 .pruning-tree-option small{display:block}
 .pruning-sheet .pruning-tree-option button{font-size:13px;width:auto;padding:8px}
 .pruning-sheet .pruning-summary{margin:0;font-size:14px}
 .pruning-sheet button:disabled{opacity:.5}`;
 document.head.append(style);
 const treeSvg=(fill,stroke,dash)=>`<svg viewBox="0 0 24 24" width="12" height="12"><path d="${typeof CampoTreeMapIcon!=='undefined'?CampoTreeMapIcon.path(false):'M12 2L5 11h3l-4 6h6v5h4v-5h6l-4-6h3Z'}" fill="${fill}" stroke="${stroke}" stroke-width="1.6" ${dash?'stroke-dasharray="2.2 1.6"':''} stroke-linejoin="round"/></svg>`;
 // ---------- desenho ----------
 let PotTree=null;const paths={};
 function marker(ll,options){
  if(!PotTree)PotTree=L.CircleMarker.extend({_updatePath(){
   const r=this._renderer;if(!r._drawing||this._empty())return;
   const c=r._ctx,p=this._point,s=this._radius/12*1.15,o=this.options;
   const shape=paths[o.grouped?'g':'s']||=new Path2D(typeof CampoTreeMapIcon!=='undefined'?CampoTreeMapIcon.path(Boolean(o.grouped)):'M12 2L5 11h3l-4 6h6v5h4v-5h6l-4-6h3Z');
   c.save();
   if(o.target){c.beginPath();c.arc(p.x,p.y,this._radius*1.9,0,Math.PI*2);c.strokeStyle='#1565c0';c.lineWidth=3;c.stroke();}
   c.translate(p.x-12*s,p.y-12*s);c.scale(s,s);c.lineJoin='round';
   c.lineWidth=3.2;c.strokeStyle='rgba(255,255,255,.9)';c.stroke(shape);
   c.fillStyle=o.done?'rgba(150,150,150,.75)':'rgba(255,236,204,.95)';c.fill(shape);
   c.setLineDash(o.done?[]:[2.2,1.6]);c.lineWidth=1.8;c.strokeStyle=o.done?'#555':o.unchecked?'#1565c0':'#d35400';c.stroke(shape);
   c.restore();
  }});
  return new PotTree(ll,options);
 }
 function paint(){
  if(typeof fieldMap==='undefined'||!fieldMap)return;
  if(!layer){
   // A camada fica visível por cima, mas NÃO recebe toques: assim o toque na árvore, na rede ou no vão continua funcionando normal.
   const pane=fieldMap.createPane('pruningPane');pane.style.zIndex='645';pane.style.pointerEvents='none';
   renderer=L.canvas({pane:'pruningPane',padding:.2});layer=L.layerGroup().addTo(fieldMap);fieldMap.on('moveend',schedule);
  }
  const route=activePoints(),{list}=route,answers=localAnswers();
  bar.hidden=!list.length;
  if(route.answers!==answers){
   route.answers=answers;route.answered=list.reduce((total,point)=>total+!pending(point,answers),0);
   if(list.length)$('pruningBarText').innerHTML=`Pontos de poda ${route.id?'da rota':'das suas rotas'}: <b>${route.answered} de ${list.length}</b> respondidos <span class="pruning-legend"><i>${treeSvg('#2e7d32','#fff',false)}</i>mapeado <i>${treeSvg('#ffeccc','#d35400',true)}</i>potencial</span>`;
  }
  const wanted=new Set();
  if(list.length&&fieldMap.getZoom()>=MIN_ZOOM){
   for(const point of viewportPoints()){
    const key=String(point.post),a=answerOf(point,answers),done=Boolean(a&&a.answer!=='nao_verificado'),unchecked=a?.answer==='nao_verificado',selected=target===point.post;
    const radius=Math.max(8,Math.min(14,6+Math.sqrt(point.mo)*1.5)),grouped=point.mo>=3,signature=[point.lat,point.lon,radius,grouped,done,unchecked,selected].join('|');
    wanted.add(key);
    let entry=pointMarkers.get(key);
    if(!entry){
     const pointMarker=marker([point.lat,point.lon],{renderer,radius,grouped,done,unchecked,target:selected,stroke:false,fillOpacity:0,interactive:false}).addTo(layer);
     pointMarkers.set(key,{marker:pointMarker,signature});
    }else if(entry.signature!==signature){
     entry.marker.setLatLng?.([point.lat,point.lon]);
     entry.marker.setRadius?.(radius);
     Object.assign(entry.marker.options,{grouped,done,unchecked,target:selected});
     entry.marker.redraw?.();entry.signature=signature;
    }
   }
  }
  for(const [key,entry]of pointMarkers)if(!wanted.has(key)){layer.removeLayer(entry.marker);pointMarkers.delete(key);}
  if(!list.length||fieldMap.getZoom()<MIN_ZOOM){guide?.remove();guide=null;return;}
  paintGuide();
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(paint,120);}
 function gps(){return typeof deviceGPSPosition!=='undefined'&&deviceGPSPosition&&Date.now()-Date.parse(deviceGPSPosition.timestamp)<30000?deviceGPSPosition:null;}
 const canConfirmRemotely=()=>window.CampoAccount?.current()?.role==='admin';
 function absenceEvidence(point,here){
  const hasCoords=here&&Number.isFinite(here.lat)&&Number.isFinite(here.lon);
  const distance=hasCoords?metres([here.lat,here.lon],[point.lat,point.lon]):null;
  const precise=Number.isFinite(here?.accuracy)&&here.accuracy>=0&&here.accuracy<=30;
  return {distance,precise,valid:distance!==null&&distance<=40&&precise};
 }
 function metres(a,b){const k=Math.cos(a[0]*Math.PI/180)*111320;return Math.hypot((b[1]-a[1])*k,(b[0]-a[0])*110540);}
 function bearing(a,b){const deg=(Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0])*180/Math.PI+360)%360;return ['↑','↗','→','↘','↓','↙','←','↖'][Math.round(deg/45)%8];}
 function paintGuide(){
  guide?.remove();guide=null;
  const point=(data.points||[]).find(p=>p.post===target),here=gps();
  if(!point||!here||typeof fieldMap==='undefined')return;
  guide=L.polyline([[here.lat,here.lon],[point.lat,point.lon]],{color:'#1565c0',weight:3,dashArray:'6 6',interactive:false}).addTo(fieldMap);
  const d=metres([here.lat,here.lon],[point.lat,point.lon]);
  const busyHere=d<=ARRIVE&&pending(point)&&(formBusy()||Boolean($('sharedTreeCard')&&!$('sharedTreeCard').hidden));
  $('pruningNext').textContent=busyHere?`📍 Você está no poste ${point.post} · toque na árvore laranja`:`➜ ${d<1000?Math.round(d)+' m':(d/1000).toFixed(1).replace('.',',')+' km'} ${bearing([here.lat,here.lon],[point.lat,point.lon])} · próximo`;
  if(d<=ARRIVE&&!arrived.has(point.post)&&pending(point)){
   arrived.add(point.post);
   // Não interrompe quem está atualizando/cadastrando uma árvore: só avisa na barra.
   if(!busyHere)openSheet(point);
  }
 }
 setInterval(()=>{if(target&&!document.hidden)paintGuide();},2500);
 function focusPoint(point,open){
  target=point.post;
  if(open)arrived.add(point.post);
  if(typeof fieldMap!=='undefined'&&fieldMap)fieldMap.setView([point.lat,point.lon],Math.max(fieldMap.getZoom(),19),{animate:false});
  paint();
  if(open)openSheet(point);
 }
 function nextPoint(exclude=''){
  const list=routePoints().filter(point=>point.post!==exclude&&pending(point));
  if(!list.length){
   if(!exclude){$('pruningNext').textContent='✓ Todos respondidos';target=null;paint();}
   return false;
  }
  const here=gps(),from=here?[here.lat,here.lon]:typeof fieldMap!=='undefined'&&fieldMap?[fieldMap.getCenter().lat,fieldMap.getCenter().lng]:[list[0].lat,list[0].lon];
  const sorted=list.map(p=>({p,d:metres(from,[p.lat,p.lon])})).sort((a,b)=>a.d-b.d);
  const reached=here&&(sorted.find(x=>x.p.post===target&&x.d<=ARRIVE)||(sorted[0].d<=ARRIVE?sorted[0]:null));
  if(reached)focusPoint(reached.p,true);
  else focusPoint((sorted.find(x=>x.p.post!==target)||sorted[0]).p,false);
  return true;
 }
 $('pruningNext').onclick=()=>nextPoint();
 // ---------- cartão de resposta ----------
 function formBusy(){try{return (typeof editing!=='undefined'&&Boolean(editing))||(typeof fieldHasChanges==='function'&&fieldHasChanges());}catch{return false;}}
 const postKey=value=>String(value??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'').replace(/^0+/,'');
 // Apenas os cadastros do poste entram na confirmação. Os demais são sugestões de conferência.
 function treeOptions(point){
  const source=typeof visibleSharedTrees==='function'?visibleSharedTrees():[];
  const current=postKey(point.post),linked=new Map(),nearby=new Map();
  for(const t of source){
   if(!t.id)continue;
   const pole=postKey(t.pole);
   const distance=t.lat!==''&&t.lat!=null&&t.lon!==''&&t.lon!=null&&Number.isFinite(Number(t.lat))&&Number.isFinite(Number(t.lon))
    ?Math.round(metres([point.lat,point.lon],[Number(t.lat),Number(t.lon)])):null;
   const row={id:t.id,pole,species:t.species||t.suggestedSpecies||'Árvore sem espécie identificada',veraBase:Boolean(t.veraBase),distance};
   if(pole===current)linked.set(t.id,row);
   else if(distance!==null&&distance<=NEARBY)nearby.set(t.id,row);
  }
  const sorted=list=>[...list.values()].sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity)||a.id.localeCompare(b.id));
  return {linked:sorted(linked),nearby:sorted(nearby)};
 }
 function openSheet(point,{step='',message=''}={}){
  const a=answerOf(point),here=gps(),d=here?Math.round(metres([here.lat,here.lon],[point.lat,point.lon])):null;
  const draft=read(checklistKey(point)),{linked,nearby}=treeOptions(point);
  const routeByPost=new Map(routePoints().map(item=>[postKey(item.post),item]));
  let quantity=Math.max(1,Math.min(200,Math.round(Number(draft?.quantity)||Number(a?.trees)||Number(point.mo)||1)));
  const candidates=[...linked,...nearby];
  const permitted=new Map(candidates.map(t=>[t.id,t]));
  const selected=new Set((draft?.ids||a?.treeIds||[]).filter(id=>permitted.has(id)));
  sheet.innerHTML=`<form method="dialog">
   <h3>Tem árvore neste poste?</h3>
   <p class="small">Poste <b>${esc(point.post)}</b> · a última poda teve <b>${esc(point.mo)}</b> árvore(s)${d!=null?` · você está a <b>${d} m</b>`:''}</p>
   ${a?`<p class="small">Já respondido: <b>${esc({existe:'tem árvore',nao_existe:'não existe mais',nao_verificado:'não consegui verificar'}[a.answer]||a.answer)}</b>${a.trees?` (${esc(a.trees)})`:''}${a.confirmationMode==='admin_remote'?' · confirmação administrativa sem GPS':''}${a.pendingSync?' · aguardando sincronização':''}</p>`:''}
   <div class="pruning-actions" data-step="main">
    <button type="button" class="pruning-yes" data-go="yes">🌳 SIM, tem árvore</button>
    <button type="button" class="pruning-no" data-answer="nao_existe">✕ NÃO, não existe mais</button>
    ${canConfirmRemotely()&&!absenceEvidence(point,here).valid?'<p class="small">Seu perfil pode confirmar a ausência à distância. A resposta fica identificada como administrativa.</p>':''}
    <button type="button" class="secondary" data-go="no">? Não consegui ver</button>
    <button type="button" class="secondary" data-next>Seguir para o próximo ponto</button>
    <button type="submit" class="secondary">Fechar</button>
   </div>
   <div class="pruning-actions" data-step="yes" hidden>
    <b>Quantas árvores você encontrou?</b>
    <div class="pruning-count"><button type="button" data-step-n="-1" aria-label="Diminuir quantidade">−</button><output id="pruningTrees"></output><button type="button" data-step-n="1" aria-label="Aumentar quantidade">+</button></div>
    <b>Marque as árvores que encontrou neste poste</b>
    ${candidates.length?`<div class="pruning-checklist">${candidates.map(t=>{
     const same=t.pole===postKey(point.post);
     const location=same?'Neste poste':t.pole?'Poste atual '+esc(t.pole):'Sem ID de poste';
     const distance=t.distance===null?'':' · '+t.distance+' m';
     const reference=t.veraBase?t.id.replace(/^vera-/,''):(t.id.length>12?'…'+t.id.slice(-8):t.id);
     return `<div class="pruning-tree-option"><label><input type="checkbox" data-tree="${esc(t.id)}"${selected.has(t.id)?' checked':''}><span>${esc(t.species)}<small>${t.veraBase?'VERA · ':''}${location}${distance} · ID ${esc(reference)}</small></span></label>
      ${same?`<button type="button" class="secondary" data-update="${esc(t.id)}" aria-label="Editar ${esc(t.species)}">Editar</button>`:
      routeByPost.has(t.pole)?`<button type="button" class="secondary" data-neighbor="${esc(t.pole)}" aria-label="Ver ponto do poste ${esc(t.pole)}">Ver poste</button>`:''}</div>`;
    }).join('')}</div>`:'<p class="small">Nenhuma árvore cadastrada foi encontrada neste poste ou nas proximidades.</p>'}
    <p id="pruningSummary" class="pruning-summary" role="status"></p>
    <p id="pruningRelinkNotice" class="small" role="status" hidden></p>
    <button type="button" class="pruning-yes" data-confirm disabled>Confirmar vínculo</button>
    <button type="button" class="secondary" data-register>＋ Cadastrar árvore neste poste</button>
    <button type="button" class="secondary" data-next>Seguir para o próximo ponto</button>
    <button type="button" class="secondary" data-go="main">Voltar</button>
   </div>
   <div class="pruning-actions" data-step="no" hidden>
    <b>Por que não conseguiu ver?</b>
    ${['Portão fechado','Cachorro ou perigo','Chuva ou alagado','Não achei o poste','Vínculo com o poste vizinho a conferir','Outro motivo'].map(r=>`<button type="button" class="secondary" data-answer="nao_verificado" data-reason="${r}">${r}</button>`).join('')}
    <button type="button" class="secondary" data-go="main">Voltar</button>
   </div>
   <p id="pruningMsg" class="pruning-msg" role="status"></p></form>`;
  const steps=[...sheet.querySelectorAll('[data-step]')],msg=$('pruningMsg'),confirmButton=sheet.querySelector('[data-confirm]');
  const save=()=>checkpoint(point,quantity,[...selected]);
  function refresh(){
   $('pruningTrees').value=quantity;
   const difference=quantity-selected.size;
   $('pruningSummary').textContent=`${selected.size} de ${quantity} selecionada(s). `+(difference>0
    ?`Falta marcar ou cadastrar ${difference}.`:difference<0?'Desmarque o excedente ou ajuste a quantidade.':'Pronto para confirmar.');
   confirmButton.disabled=difference!==0;
   confirmButton.textContent=quantity===1?'Confirmar vínculo de 1 árvore':`Confirmar vínculo de ${quantity} árvores`;
   const moves=[...selected].filter(id=>permitted.get(id)?.pole!==postKey(point.post)).length;
   const notice=$('pruningRelinkNotice');
   notice.hidden=!moves;
   notice.textContent=moves===1?`Ao confirmar, o vínculo de 1 cadastro será corrigido para o poste ${point.post}.`:
    `Ao confirmar, o vínculo de ${moves} cadastros será corrigido para o poste ${point.post}.`;
  }
  function show(name){steps.forEach(node=>{node.hidden=node.dataset.step!==name;});msg.textContent='';}
  sheet.querySelectorAll('[data-go]').forEach(button=>button.onclick=()=>show(button.dataset.go));
  sheet.querySelectorAll('[data-step-n]').forEach(button=>button.onclick=()=>{quantity=Math.max(1,Math.min(200,quantity+Number(button.dataset.stepN)));save();refresh();});
  sheet.querySelectorAll('[data-tree]').forEach(input=>input.onchange=()=>{if(input.checked)selected.add(input.dataset.tree);else selected.delete(input.dataset.tree);save();refresh();});
  sheet.querySelectorAll('[data-answer]').forEach(button=>button.onclick=()=>answer(point,button.dataset.answer,button.dataset.reason||''));
  confirmButton.onclick=()=>{
   const available=treeOptions(point);
   const byId=new Map([...available.linked,...available.nearby].map(t=>[t.id,t]));
   const current=postKey(point.post),moves=[];
   for(const id of selected){
    const before=permitted.get(id),after=byId.get(id);
    if(!after||(after.pole!==current&&after.pole!==before.pole)){
     selected.delete(id);save();
     openSheet(point,{step:'yes',message:'Um vínculo mudou. Confira a lista atualizada antes de confirmar.'});
     return;
    }
    if(after.pole!==current)moves.push({id,from:after.pole});
   }
   if(selected.size===quantity)answer(point,'existe','',[...selected],moves);
  };
  function fillPole(){
   $('pole').value=point.post;
   $('pole').dispatchEvent(new Event('input',{bubbles:true}));
   $('pole').dispatchEvent(new Event('change',{bubbles:true}));
  }
  const edit=async id=>{
   save();
   if(!id&&formBusy()){msg.textContent='Salve ou encerre o cadastro aberto antes de começar outra árvore.';return;}
   sheet.close();
   if(id){
    const opened=typeof editSharedTree==='function'&&await editSharedTree(id);
    if(!opened){openSheet(point,{step:'yes',message:'O cadastro não abriu. Confira o rascunho ou sincronize as fotos e tente novamente.'});return;}
    sharedContext.pruningPost=String(point.post);
    scheduleDraft();
    return;
   }
   sharedContext.pruningPost=String(point.post);
   if(typeof setMapFullscreen==='function')setMapFullscreen(false);
   view('inspect');
   fillPole();
   if(typeof setTreeLocation==='function')setTreeLocation(point.lat,point.lon);
   $('pole').scrollIntoView({block:'center',behavior:'smooth'});
   toast(`Poste ${point.post} preenchido. Marque a posição da árvore e use Salvar e próxima para voltar à conferência.`);
  };
  sheet.querySelector('[data-register]').onclick=()=>void edit('');
  sheet.querySelectorAll('[data-update]').forEach(button=>button.onclick=()=>void edit(button.dataset.update));
  sheet.querySelectorAll('[data-neighbor]').forEach(button=>button.onclick=()=>{
   const next=routeByPost.get(button.dataset.neighbor);
   if(next){save();sheet.close();focusPoint(next,true);}
  });
  sheet.querySelectorAll('[data-next]').forEach(button=>button.onclick=()=>{
   save();
   sheet.close();
   if(!nextPoint(point.post))openSheet(point,{step:steps.find(node=>!node.hidden).dataset.step,
    message:'Este é o último ponto pendente. Você pode voltar à rota e concluir a conferência depois.'});
  });
  refresh();
  show(step||(draft?'yes':'main'));
  msg.textContent=message;
  if(!sheet.open)sheet.showModal?.();
 }
 function uuid(){return (crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g,'');}
 async function answer(point,kind,reason='',treeIds=[],poleChanges=[]){
  const here=gps(),msg=$('pruningMsg');
  const proof=absenceEvidence(point,here);
  const remote=kind==='nao_existe'&&!proof.valid&&canConfirmRemotely();
  if(kind==='nao_existe'&&!proof.valid&&!remote){
   msg.textContent=proof.distance===null?'Ligue o GPS (botão Centralizar) e espere ele achar você.':
    `Chegue a até 40 m do poste (você está a ${Math.round(proof.distance)} m)${!proof.precise?' e espere o GPS firmar':''}.`;
   return;
  }
  const position=remote?null:here;
  const item={id:uuid(),operator:operator(),post:point.post,routeId:activeRoute()?.id||point.routes?.[0]||null,answer:kind,trees:treeIds.length,
   ...(kind==='existe'&&{treeIds,...(poleChanges.length&&{poleChanges})}),
   ...(remote&&{adminConfirmation:true,confirmationMode:'admin_remote'}),
   reason:kind==='nao_verificado'?reason:'',lat:position?.lat??null,lon:position?.lon??null,accuracy:position?.accuracy??null,createdAt:new Date().toISOString()};
  const queue=outbox.filter(x=>!belongs(x)||x.post!==point.post).concat(item);
  if(!write(OUTBOX,queue)){msg.textContent='Não foi possível salvar a confirmação neste aparelho. Tente novamente.';return;}
  outbox=queue;invalidateLocalAnswers();
  clearChecklist(point);
  sheet.close();
  if(kind==='existe')toast(`Poste ${point.post}: ${item.trees} árvore(s) selecionada(s). ${navigator.onLine?'Enviando confirmação…':'Salvo no aparelho. Aguardando conexão.'}`);
  else if(remote)toast(`Confirmação administrativa do poste ${point.post} salva. ${navigator.onLine?'Enviando…':'Aguardando conexão.'}`);
  else toast(kind==='nao_existe'?`Ponto ${point.post} confirmado sem árvore.`:`Ponto ${point.post} marcado para voltar depois.`);
  void flush();
  if(target===point.post&&kind!=='nao_verificado')target=null;
  paint();
 }
 function toast(text){const status=$('mapstatus');if(status)status.textContent=text;}
 // ---------- sincronização ----------
 async function flush(){
  if(flushing||!outbox.some(belongs)||!navigator.onLine)return;
  flushing=true;
  try{
   for(const item of outbox.filter(belongs)){
    if(!belongs(item)||!outbox.some(row=>row.id===item.id))continue;
    // Um vínculo corrigido existe primeiro no aparelho. Envie a resposta depois da edição.
    if(typeof records!=='undefined'&&item.treeIds?.some(id=>records.some(r=>r.id===id&&!r.deletedRemote&&
      r.updatedAt!==r.sharedLocalVersion)))continue;
    const response=await fetch('/api/field/pruning-answer',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json'},body:JSON.stringify(item)});
    const body=await response.json().catch(()=>null);
    const missingApi=response.status===404&&!/pontos de poda/i.test(body?.error||'');
    if(missingApi){available=false;break;}
    if(response.status===409){
     toast(`Poste ${item.post}: a confirmação está salva aqui. Aguardando enviar os cadastros à base compartilhada.`);
     continue;
    }
    if(response.ok||[400,404,422].includes(response.status)||(item.adminConfirmation&&response.status===403)){
     outbox=outbox.filter(row=>row.id!==item.id);invalidateLocalAnswers();write(OUTBOX,outbox);
     const point=(data.points||[]).find(p=>p.post===item.post);
     if(response.ok&&body?.answer){
      if(point){point.answer=body.answer;write(CACHE,data);}
      if(item.poleChanges?.length){
       if(typeof sharedCycle==='function')void sharedCycle();
       void load();
      }
      if(item.answer==='existe')toast(`Poste ${item.post}: ${item.trees} árvore(s) confirmada(s) e vinculada(s).`);
      if(body.answer.confirmationMode==='admin_remote')toast(`Poste ${item.post} confirmado sem árvore pela administração.`);
     }
     else if(!response.ok){
      if(point&&item.treeIds&&!read(checklistKey(point)))checkpoint(point,item.trees,item.treeIds);
      toast(`Ponto ${item.post}: ${body?.error||'resposta recusada pelo servidor.'}`);
     }
    }
   }
  }catch{}finally{flushing=false;paint();}
 }
 function recordSaved(record,post,reopen){
  const point=(data.points||[]).find(item=>postKey(item.post)===postKey(post));
  if(!point)return;
  const draft=read(checklistKey(point));
  const ids=new Set(draft?.ids||answerOf(point)?.treeIds||[]);
  const linked=postKey(record.pole)===postKey(point.post);
  if(linked)ids.add(record.id);else ids.delete(record.id);
  checkpoint(point,draft?.quantity||Number(point.mo)||1,[...ids]);
  if(reopen)openSheet(point,{step:'yes',message:linked?'Cadastro salvo e marcado nesta conferência.':'O cadastro foi salvo em outro poste e não entrou nesta conferência.'});
 }
 async function load(){
  if(loading||!navigator.onLine||!available)return;
  loading=true;
  try{
   const response=await fetch('/api/field/pruning-points',{cache:'no-store'});
   if(response.status===404||response.status===405){available=false;return;}
   const body=await response.json().catch(()=>null);
   if(response.ok&&Array.isArray(body?.points)){data={points:body.points,at:new Date().toISOString()};write(CACHE,data);}
  }catch{}finally{loading=false;}
  paint();
 }
 // Aviso ao encerrar a rota com pontos sem resposta (não bloqueia o encerramento).
 document.addEventListener('click',event=>{
  if(!event.target.closest?.('#fieldRouteClose'))return;
  setTimeout(()=>{
   const route=activeRoute(),form=$('fieldRouteCloseForm');if(!route||!form)return;
   const left=(data.points||[]).filter(p=>p.routes?.includes(route.id)&&pending(p));
   form.querySelector('.pruning-warn')?.remove();
   if(!left.length)return;
   const box=document.createElement('p');box.className='pruning-warn small';box.style.cssText='background:#fff3e0;color:#5d3200;padding:8px;border-radius:8px';
   box.innerHTML=`⚠ <b>${left.length} ponto(s) de poda desta rota sem resposta.</b> Se encerrar assim, eles vão para a gestão como "passou sem resposta". Toque em "Voltar" e use "Próximo ponto" para respondê-los.`;
   form.querySelector('.sectionhead')?.after(box);
  },60);
 },true);
 window.addEventListener('online',()=>{void flush();void load();});
 window.addEventListener('campo-shared-sync-finished',()=>void flush());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){void flush();void load();}});
 function start(){paint();void load();void flush();}
 setInterval(()=>{if(!document.hidden)void load();},5*60*1000);
 setInterval(()=>{if(!document.hidden)void flush();},15000);
 let lastRoute=null;setInterval(()=>{const id=activeRoute()?.id||null;if(id!==lastRoute){lastRoute=id;target=null;paint();}},2000);
 window.CampoPruningPoints={start,reload:load,recordSaved,points:()=>data.points,outbox:()=>outbox,visible:()=>typeof fieldMap!=='undefined'&&fieldMap&&fieldMap.getZoom()>=MIN_ZOOM?viewportPoints():[],open:openSheet,answered:point=>!pending(point)};
})();
