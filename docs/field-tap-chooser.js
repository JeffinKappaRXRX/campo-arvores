'use strict';
// Seletor de toque do mapa de campo: quando um toque cai em cima de mais de uma coisa (árvore cadastrada, ponto de poda,
// poste/rede, vão da rota), o app pergunta o que abrir em vez de adivinhar. Com uma coisa só, segue o comportamento normal.
(()=>{
 const $=id=>document.getElementById(id);
 if(!$('map'))return;
 const RADIUS=22,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const box=document.createElement('dialog');box.id='tapChooser';box.className='pruning-sheet tap-chooser';document.body.append(box);
 const style=document.createElement('style');style.textContent='.tap-chooser .tap-list{display:grid;gap:8px;margin-top:10px}.tap-chooser .tap-list button{padding:12px;font-size:15px;text-align:left}';document.head.append(style);
 function toolMode(){
  try{
   if(typeof mapRulerState!=='undefined'&&mapRulerState.active)return true;
   if(window.streetViewPicking?.())return true;
   if(window.CampoFieldRouteMap?.toolActive?.())return true;
  }catch{}
  return false;
 }
 function candidates(x,y){
  const out=[],latlng=fieldMap.containerPointToLatLng([x,y]),lat=latlng.lat,lng=latlng.lng,px=(a,b)=>{const q=fieldMap.latLngToContainerPoint([a,b]);return Math.hypot(q.x-x,q.y-y);};
  // Árvores cadastradas (equipe e base VERA)
  try{
   if(typeof inspectionPinEntries!=='undefined')for(const entry of inspectionPinEntries.values()){
    const r=entry.record,d=px(Number(r.lat),Number(r.lon));if(d>RADIUS)continue;
    if(r._cluster)out.push({d,kind:'grupo',label:`🌳 Grupo de ${r._cluster.count} árvores · ampliar`,run:()=>fieldMap.fitBounds(r._cluster.bounds,{padding:[35,35],maxZoom:Math.min(22,fieldMap.getZoom()+3)})});
    else out.push({d,kind:'arvore',label:`🌳 ${r.veraBase?'Atualizar':'Abrir'} árvore: ${r.species||'sem espécie'}${r.pole?' · poste '+r.pole:''}`,run:()=>{if(typeof sharedPin==='function')sharedPin(r);}});
   }
  }catch{}
  // Pontos de poda da rota
  try{for(const p of window.CampoPruningPoints?.visible?.()||[]){const d=px(p.lat,p.lon);if(d<=RADIUS)out.push({d,kind:'poda',label:`🟠 Ponto de poda · poste ${p.post}${window.CampoPruningPoints.answered(p)?' (já respondido)':''}`,run:()=>window.CampoPruningPoints.open(p)});}}catch{}
  // Poste / rede elétrica
  try{
   if(typeof CampoNetworkHit!=='undefined'&&typeof visibleMapFeatures==='function'){
    const zoom=fieldZoom(),project=c=>CampoNetworkHit.project(c,zoom),visible=cappedFieldFeatures(visibleMapFeatures()),point=[lng,lat];
    const hit=(zoom>=FIELD_POLE_ZOOM?closestFieldPole(visible,point,project):null)||CampoNetworkHit.closest(visible,point,project);
    const add=f=>{
     const cls=typeof featureClass==='function'?featureClass(f):'',code=typeof fieldSwitchCode==='function'?fieldSwitchCode(f):'';
     if(code){const ready=window.CampoFieldRouteMap?.keyReady?.(code);out.push({d:RADIUS,kind:'chave',label:`🔶 Chave ${code}${ready?' · confirmar inspeção':''}`,run:()=>{if(ready){if(typeof setMapFullscreen==='function')setMapFullscreen(true);window.CampoFieldRouteMap.openKey(code);}else showFeature(f);}});return;}
     const name=(typeof featureValue==='function'?featureValue(f,'pole'):'')||(typeof featureLabel==='function'?featureLabel(f):'')||'';
     out.push({d:RADIUS,kind:'rede',label:`⚡ ${cls==='POSTE'?'Poste':cls==='EQUIPAMENTO'?'Equipamento':'Rede'}${name?' '+name:''}`,run:()=>showFeature(f)});
    };
    if(hit){
     add(hit);
     // Chave em cima do poste (ou poste debaixo da chave): oferece os dois.
     const cls=typeof featureClass==='function'?featureClass(hit):'';
     const pair=typeof adjacentFieldPoint==='function'?(cls==='POSTE'?adjacentFieldPoint(hit,'EQUIPAMENTO'):cls==='EQUIPAMENTO'?adjacentFieldPoint(hit,'POSTE'):null):null;
     if(pair)add(pair);
    }
   }
  }catch{}
  // Vão da rota (só em cima da linha)
  try{
   const span=window.CampoFieldRouteMap?.span?.([lng,lat]);
   if(span&&Array.isArray(span.line)&&typeof fieldMapPixelDistance==='function'&&fieldMapPixelDistance([lat,lng],span.line)<=16)
    out.push({d:RADIUS+1,kind:'vao',label:`🛣️ Vão da rota${span.block?' · chave '+span.block:''}`,run:()=>showRouteSpanFeature(span)});
  }catch{}
  return {list:out.sort((a,b)=>a.d-b.d),lat,lng};
 }
 function choose(found){
  box.innerHTML=`<form method="dialog"><h3>O que você quer abrir aqui?</h3><p class="small">Tem mais de uma coisa neste ponto do mapa.</p><div class="tap-list">${
   found.list.map((c,i)=>`<button type="button" data-i="${i}" class="${i?'secondary':''}">${esc(c.label)}</button>`).join('')}
   <button type="button" class="secondary" data-mark="1">📍 Marcar a árvore aqui</button><button type="submit" class="secondary">Cancelar</button></div></form>`;
  box.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{box.close();found.list[Number(b.dataset.i)].run();});
  box.querySelector('[data-mark]').onclick=()=>{box.close();if(typeof setTreeLocation==='function')setTreeLocation(found.lat,found.lng);};
  box.showModal?.();
 }
 function onTap(event){
  if(event.target.closest?.('.leaflet-control,.leaflet-popup,button,a,input,select,textarea,dialog,#pruningBar'))return;
  if(toolMode())return;
  const rect=fieldMap.getContainer().getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
  const found=candidates(x,y),items=found.list.filter(c=>c.kind!=='grupo'||found.list.length===1);
  const onIcon=Boolean(event.target.closest?.('.leaflet-marker-icon'));
  const points=items.filter(c=>c.kind==='arvore'&&c.d<=14||c.kind==='poda'),near=points.filter(c=>c.d<=14),others=items.filter(c=>c.kind==='rede'||c.kind==='chave'||c.kind==='vao');
  const stop=()=>{event.stopImmediatePropagation();event.preventDefault();};
  if(onIcon){
   // Tocou em cima do ícone de uma árvore: abre a árvore, a menos que outro ponto (árvore/poda) esteja colado nela.
   if(near.length>1){stop();choose({...found,list:[...near,...others]});}
   return;
  }
  if(points.length&&(points.length>1||others.length)||others.some(c=>c.kind==='chave')&&others.length>1){stop();choose({...found,list:[...points,...others]});return;}
  // Uma coisa só: ponto de poda abre direto; árvore abre a árvore; rede, vão ou área vazia seguem o fluxo normal do mapa.
  if(points.length===1){stop();points[0].run();}
 }
 // O mapa é criado depois deste arquivo: liga o seletor assim que ele existir.
 const wait=setInterval(()=>{if(typeof fieldMap!=='undefined'&&fieldMap){clearInterval(wait);fieldMap.getContainer().addEventListener('click',onTap,true);}},500);
 window.CampoTapChooser={candidates};
})();
