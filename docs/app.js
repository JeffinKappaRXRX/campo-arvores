'use strict';
const $=id=>document.getElementById(id);let formSaveBusy=false;let db,records=[],photos=[],origin=null,editing=null,draftTimer,stream=null,liveAngle=null,heightMeasurement=null,plantIdentification=null;
document.title='ARBORA · Inspeção de vegetação';const fieldBrand=document.querySelector('header .brand span');if(fieldBrand?.firstChild)fieldBrand.firstChild.textContent='ARBORA';
const fields=['inspector','feeder','lat','lon','height','dap','circ','position','pole','span','spanNetwork','os','species','note','poda','projection','grouped','treeSite','access','noNetwork','mt','bt','at','mtDistance','btDistance','atDistance'];
const tell=s=>{$('message').textContent=s;};const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const n of ['mt','bt','at'])$('networks').insertAdjacentHTML('beforeend',`<div class="network"><label><input id="${n}" type="checkbox"> Rede ${n.toUpperCase()} presente</label><label>Copa → ${n.toUpperCase()} · cm<input id="${n}Distance" type="number" min="0" step="0.1" inputmode="decimal" placeholder="Ex.: 50" aria-describedby="${n}DistanceHint ${n}DistanceWarning" disabled><small id="${n}DistanceHint" class="distance-equivalent">Informe em centímetros</small><small id="${n}DistanceWarning" class="distance-warning" role="status" hidden></small></label></div>`);
$('networks').insertAdjacentHTML('beforeend','<div class="network"><label><input id="noNetwork" type="checkbox"> Sem rede próxima</label></div>');
const unknownTree=document.createElement('button');
unknownTree.type='button';unknownTree.className='secondary';unknownTree.textContent='Espécie não identificada';
$('species').after(unknownTree);
unknownTree.onclick=()=>{
 $('species').value='Não identificada';
 $('species').dispatchEvent(new Event('input',{bubbles:true}));
};
for(const [id,name]of [['poda','Necessita poda?'],['projection','Árvore em projeção?'],['grouped','Poda agrupada?']])$('flags').insertAdjacentHTML('beforeend',`<label>${name}<select id="${id}"><option value="">Não avaliado</option><option value="sim">Sim</option><option value="nao">Não</option></select></label>`);
$('flags').insertAdjacentHTML('beforeend','<label>Local da árvore<select id="treeSite"><option value="">Não informado</option><option value="publico">Público — área pública</option><option value="privado">Privado — dentro de terreno particular</option></select></label>');
$('flags').insertAdjacentHTML('beforeend','<label>Acesso<select id="access"><option value="">Não informado</option><option value="Sim">Sim</option><option value="Não">Não</option></select></label>');
function restoreFieldAccess(value){
 const input=$('access');
 input.querySelector('[data-previous-access]')?.remove();
 const previous=String(value??'');
 const key=previous.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const answer=key==='sim'||value===true?'Sim':key==='nao'||value===false?'Não':'';
 if(!answer&&key){
  const option=new Option('Valor anterior: '+previous,previous);
  option.dataset.previousAccess='';
  input.add(option);
 }
 input.value=answer||(key?previous:'');
}
let databaseOpening=null,draftStore=null,fieldRestoring=false;
function fieldDraftStore(){return draftStore||(draftStore=CampoDraftStore.create({snapshot:()=>read(),write:value=>req('meta','readwrite',s=>s.put(value,'draft')),read:()=>req('meta','readonly',s=>s.get('draft')),remove:()=>req('meta','readwrite',s=>s.delete('draft'))}));}
async function checkpointDraft(){if(fieldRestoring)throw Error('Aguarde a recuperação do formulário local.');if(typeof autoStartInspectionClock==='function')autoStartInspectionClock();return fieldDraftStore().checkpoint();}
function openFieldDatabase(){
 if(db)return Promise.resolve(db);if(databaseOpening)return databaseOpening;
 databaseOpening=new Promise((resolve,reject)=>{const request=indexedDB.open('campo-vegetacao',1);
 request.onupgradeneeded=()=>{const connection=request.result;if(!connection.objectStoreNames.contains('records'))connection.createObjectStore('records',{keyPath:'id'});if(!connection.objectStoreNames.contains('meta'))connection.createObjectStore('meta');};
 request.onsuccess=()=>{const connection=request.result;db=connection;connection.onclose=()=>{if(db===connection)db=null;};connection.onversionchange=()=>{connection.close();if(db===connection)db=null;};resolve(connection);};
 request.onerror=()=>reject(request.error||Error('Não foi possível abrir o armazenamento local.'));
 request.onblocked=()=>tell('Feche outra aba do Campo para liberar a atualização do armazenamento. Seus cadastros continuam salvos.');
 }).finally(()=>{databaseOpening=null;});return databaseOpening;
}
function invalidateFieldDatabase(connection){if(db===connection)db=null;try{connection?.close();}catch{}}
async function req(store,mode,op,readResult=request=>request.result){
 for(let attempt=0;attempt<3;attempt++){const connection=await openFieldDatabase();
 try{return await new Promise((resolve,reject)=>{let tx;try{tx=connection.transaction(store,mode);}catch(error){reject(error);return;}let result,requestError;
 tx.oncomplete=()=>resolve(result);tx.onerror=()=>{};tx.onabort=()=>reject(requestError||tx.error||new DOMException('Operação local interrompida.','AbortError'));
 try{const request=op(tx.objectStore(store));request.onsuccess=()=>{try{result=readResult(request);}catch(error){requestError=error;tx.abort();}};request.onerror=()=>{requestError=request.error;};}catch(error){try{tx.abort();}catch{}reject(error);}
 });}catch(error){if(!['InvalidStateError','AbortError'].includes(error?.name)||attempt===2)throw error;invalidateFieldDatabase(connection);await new Promise(resolve=>setTimeout(resolve,25*(attempt+1)));}
 }
}
async function loadStartupRecords(){
 if(typeof Worker!=='function')return loadLocalRecordIndex();
 return new Promise((resolve,reject)=>{
  const worker=new Worker('record-index.js');
  const records=[];
  let timer;
  const finish=(error)=>{
   clearTimeout(timer);worker.terminate();
   if(error)reject(Error(error));else resolve(records);
  };
  const armTimeout=()=>{
   clearTimeout(timer);
   timer=setTimeout(()=>finish('A leitura de cadastros locais ficou sem resposta.'),30000);
  };
  worker.onmessage=({data})=>{
   if(data.error)return finish(data.error);
   records.push(...data.batch);
   if(data.done)finish();else armTimeout();
  };
  worker.onerror=()=>finish('Falha no leitor de cadastros locais.');
  worker.onmessageerror=()=>finish('Não foi possível receber os cadastros locais.');
  armTimeout();
 });
}
async function loadLocalRecordIndex(){
 const summaries=[];
 await req('records','readonly',store=>{summaries.length=0;return store.openCursor();},request=>{
  const cursor=request.result;
  if(!cursor)return;
  summaries.push(localRecordSummary(cursor.value));
  cursor.continue();
 });
 return summaries;
}
function readLocalRecord(id){return req('records','readonly',store=>store.get(id));}
async function readLocalSnapshot(summary){
 const current=await readLocalRecord(summary.id);
 return current?.updatedAt===summary.updatedAt?current:null;
}
async function init(){
 fieldRestoring=true;
 $('form').inert=true;
 try{initGeo();}catch(error){$('mapstatus').textContent='Mapa indisponível nesta abertura: '+error.message;}
 const localStatus=$('fieldStartupStatus');
 localStatus.hidden=false;
 localStatus.textContent='Recuperando formulário e cadastros do aparelho…';
 await openFieldDatabase();
 const draft=await req('meta','readonly',s=>s.get('draft'));
 const context=await req('meta','readonly',s=>s.get('context'));
 if(draft){restore(draft);tell('Rascunho recuperado neste dispositivo.');}
 else if(context){$('inspector').value=context.inspector||'';$('feeder').value=context.feeder||'';}
 // The saved network opens in its worker while the local record index is being read.
 // Recovery mode keeps its existing sequential startup.
 const loadSavedStreets=fieldMap&&typeof initOfflineStreets==='function'&&!fieldRecovery&&recoveryPhase!=='Ruas salvas';
 const streetsBeforeNetwork=loadSavedStreets&&!navigator.onLine;
 if(streetsBeforeNetwork)void runFieldMapStartup('Ruas salvas',initOfflineStreets);
 const openingNetwork=fieldMap&&!fieldRecovery?runFieldMapStartup('Rede do aparelho',restoreFieldNetwork):null;
 $('sharepoint').value=(await req('meta','readonly',s=>s.get('sharepoint')))||DEFAULT_SHAREPOINT;
 records=await loadStartupRecords();
 fieldRestoring=false;
 $('form').inert=false;
 localStatus.hidden=true;
 renderRecords();
 void storage().catch(error=>{$('storageinfo').textContent=error.message;});
 renderPlantResult();
 if(typeof initFieldReliability==='function')await initFieldReliability(Boolean(draft));
 if(typeof initCompletion==='function')await initCompletion();
 if(typeof autoStartInspectionClock==='function')autoStartInspectionClock();
 void initSync().catch(error=>syncMessage(error.message,true));
 void checkPlantServer();
 if(!fieldMap)return;
 void initStreetAutomation().catch(error=>{$('streetStatus').textContent=error.message;});
 if(!fieldRecovery&&typeof startLiveGPS==='function')startLiveGPS();
 if(loadSavedStreets&&!streetsBeforeNetwork){
  await runFieldMapStartup('Ruas salvas',initOfflineStreets);
 }
 if(fieldRecovery){
  $('fieldRecoveryNotice').hidden=false;
  $('retryNetworkAccess').hidden=false;
  await runFieldMapStartup('Rede do aparelho',restoreFieldNetwork);
  if(typeof initSharedTrees==='function')await runFieldMapStartup('Mapa da equipe',initSharedTrees);
  return;
 }
 await openingNetwork;
 if(typeof initSharedTrees==='function')await runFieldMapStartup('Mapa da equipe',initSharedTrees);
}
let editBase=null;
// Edição que mudou a distância da rede: nova medição.
const edicaoRemedida=v=>Boolean(editing&&editBase&&window.CampoAtualizacao?.remedida(editBase,v));
function distanciasDoFormulario(){const v={};for(const k of ['mt','bt','at']){v[k]=$(k).checked;v[k+'Distance']=CampoDistanceUnits.toMetres($(k+'Distance').value);}return v;}
function read(){const v={};for(const id of fields)v[id]=$(id).type==='checkbox'?$(id).checked:CampoDistanceUnits.isNetworkField(id)?CampoDistanceUnits.toMetres($(id).value):$(id).value;const poleCheck=window.CampoFieldPoleCheck;
 if(poleCheck)v.spanNetwork=poleCheck.spanType(v.span,v.spanNetwork);
 const poleAudit=poleCheck?.audit()||null;
 if(poleAudit&&poleAudit.expected.every(key=>poleAudit.absent.includes(key))&&!v.mt&&!v.bt&&!v.at)v.noNetwork=true;
 return {...sharedContext,...v,poleAudit,spanReference:typeof CampoFieldSpanQuality==='undefined'?null:CampoFieldSpanQuality.current(v),photos,origin,editing,editBase,heightMeasurement,plantIdentification,inspectionTiming:typeof inspectionTimingSnapshot==='function'?inspectionTimingSnapshot():null,measurements:typeof measurementProvenance==='function'?measurementProvenance({...v,origin,heightMeasurement}):null};}
function restore(v){$('treeSite').value=v.treeSite||'';sharedContext={};for(const k of ['sharedVersion','externalId','imported','area','team','photoReference','address','createdAt','pruningPost'])if(v[k]!==undefined)sharedContext[k]=v[k];if(typeof restoreInspectionClock==='function')restoreInspectionClock(v);for(const id of fields){const input=$(id),value=v[id];if(id==='access')restoreFieldAccess(value);else if(input.type==='checkbox')input.checked=value===true||value==='sim';else input.value=CampoDistanceUnits.isNetworkField(id)?CampoDistanceUnits.toCentimetres(value):value??'';}photos=v.photos||[];origin=v.origin?.source==='street_view'?null:v.origin||null;editing=v.editing||null;editBase=editing?v.editBase||window.CampoAtualizacao?.base(v)||null:null;heightMeasurement=v.heightMeasurement||null;plantIdentification=v.plantIdentification||null;$('formtitle').textContent=editing?'Editar registro':'Nova árvore';if($('cancelEdit'))$('cancelEdit').hidden=!editing;refreshNetworks();window.CampoFieldPoleCheck?.restore(v.poleAudit);if(typeof CampoFieldSpanQuality!=='undefined')CampoFieldSpanQuality.restore(v.spanReference);if(typeof syncMapFeederFilter==='function')syncMapFeederFilter();drawPin();renderPhotos();renderPlantResult();if(typeof setFieldBaseline==='function')setFieldBaseline(v);if(typeof paintInspectionClock==='function')paintInspectionClock();if(typeof renderCompletion==='function')renderCompletion();}
function refreshNetworks(){for(const n of ['mt','bt','at'])$(n+'Distance').disabled=!$(n).checked;$('position').disabled=$('projection').disabled=$('noNetwork').checked;if(typeof refreshDistanceUnits==='function')refreshDistanceUnits();}
function scheduleDraft(){if(fieldRestoring)return;if(typeof autoStartInspectionClock==='function')autoStartInspectionClock();clearTimeout(draftTimer);draftTimer=setTimeout(()=>saveDraft().catch(e=>tell('Rascunho não salvo: '+e.message)),400);}
async function saveDraft(){if(fieldRestoring)throw Error('Aguarde a recuperação do formulário local.');if(typeof autoStartInspectionClock==='function')autoStartInspectionClock();return fieldDraftStore().save();}
$('form').addEventListener('input',scheduleDraft);$('form').addEventListener('change',()=>{refreshNetworks();scheduleDraft();});
for(const type of ['input','change'])$('form').addEventListener(type,()=>{if(editing)renderPhotoMinimum();});
for(const n of ['mt','bt','at'])$(n).onchange=()=>{
 if($(n).checked)$('noNetwork').checked=false;
 else $(n+'Distance').value='';
 refreshNetworks();scheduleDraft();
};
$('noNetwork').onchange=()=>{
 if($('noNetwork').checked){
  for(const n of ['mt','bt','at']){$(n).checked=false;$(n+'Distance').value='';}
  $('position').value=$('projection').value='';
 }
 refreshNetworks();scheduleDraft();
};
$('position').onchange=()=>{if($('position').value==='Projeção')$('projection').value='sim';else if($('position').value)$('projection').value='nao';scheduleDraft();};
$('projection').onchange=()=>{if($('projection').value==='nao'&&$('position').value==='Projeção')$('position').value='';scheduleDraft();};
function convertTrunkMeasure(source,target,factor){const value=$(source).value===''?NaN:Number($(source).value);$(target).value=Number.isFinite(value)&&value>0?(value*factor).toFixed(1):'';}
$('dap').oninput=()=>convertTrunkMeasure('dap','circ',Math.PI);
$('circ').oninput=()=>convertTrunkMeasure('circ','dap',1/Math.PI);
function view(name){if(typeof guardFieldNavigation==='function'&&!guardFieldNavigation(name))return;if(name==='admin'&&(typeof adminAllowed==='undefined'||!adminAllowed))return;document.querySelectorAll('.view').forEach(e=>e.hidden=e.id!==name);document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===name));if(name!=='inspect'&&typeof pauseInspectionClock==='function')pauseInspectionClock();if(name==='admin'&&typeof renderProductivity==='function')renderProductivity();if(name==='records')renderRecords();if(name==='inspect'&&typeof autoStartInspectionClock==='function')autoStartInspectionClock();if(name==='inspect')setTimeout(()=>{fieldMap?.invalidateSize();updateMapPosition();window.CampoFieldRouteMap?.refresh();},30);}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>view(b.dataset.view));
function drawPin(){updateMapPosition();if(typeof CampoFieldSpanQuality!=='undefined')CampoFieldSpanQuality.refresh();if(!origin)return;const has=$('lat').value!==''&&$('lon').value!=='';const north=has?(Number($('lat').value)-origin.lat)*111320:0,east=has?(Number($('lon').value)-origin.lon)*111320*Math.cos(origin.lat*Math.PI/180):0;$('gpsinfo').textContent=`Última leitura do aparelho: ${origin.lat.toFixed(6)}, ${origin.lon.toFixed(6)} · ${new Date(origin.timestamp).toLocaleTimeString('pt-BR')} · precisão informada ±${Math.round(origin.accuracy)} m${has?' · árvore deslocada '+Math.hypot(north,east).toFixed(1)+' m (aprox.)':''}`;}
let gpsBusy=false,gpsGeneration=0;
function gpsStatus(message){$('gpsStatus').textContent=message;}
function currentGPS(){
 return new Promise((resolve,reject)=>{
  if(!navigator.geolocation){reject(Error('Localização indisponível neste navegador'));return;}
  navigator.geolocation.getCurrentPosition(p=>{
   const c=p.coords,age=Date.now()-p.timestamp;
   if(!Number.isFinite(c.latitude)||Math.abs(c.latitude)>90||!Number.isFinite(c.longitude)||Math.abs(c.longitude)>180||
    !Number.isFinite(c.accuracy)||c.accuracy<0||!Number.isFinite(age)||age>30000||age< -5000){
    reject(Error('O aparelho devolveu uma leitura antiga ou inválida. Tente novamente'));return;
   }
   resolve({lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,timestamp:new Date(p.timestamp).toISOString()});
  },e=>reject(Error(e.code===1?'Permissão de localização recusada':e.code===2?'O aparelho não conseguiu determinar a localização':e.code===3?'Tempo limite para obter uma nova localização':e.message)),
  {enableHighAccuracy:true,timeout:20000,maximumAge:5000});
 });
}
const GPS_CENTER_ZOOM=20;
async function refreshGPS(placeTree=false){
 if(gpsBusy)return;
 gpsBusy=true;
 const generation=gpsGeneration;
 const buttons=[$('gps'),$('centerGPS')],labels=buttons.map(b=>b.textContent);
 buttons.forEach(b=>{b.disabled=true;b.textContent='Atualizando GPS…';});
 gpsStatus('Buscando a posição do aparelho…');
 try{
  const cached=typeof freshDeviceGPS==='function'?freshDeviceGPS():null;
  const position=cached||await currentGPS();
  if(generation!==gpsGeneration)return;
  const light=typeof fieldMapLight!=='undefined'&&fieldMapLight;
  if(placeTree){
   origin=position;
   $('lat').value=position.lat.toFixed(7);$('lon').value=position.lon.toFixed(7);
   mapCentered=true;
   clearTimeout(draftTimer);
   await saveDraft().catch(error=>tell('Rascunho ainda não confirmado: '+error.message));
   if(generation!==gpsGeneration)return;
  }
  if(typeof trackGpsMapMove==='function')trackGpsMapMove();
  if(placeTree)drawPin();
  if(typeof acceptLiveGPSPosition==='function')acceptLiveGPSPosition(position,false);
  if(fieldMap&&!$('map').hidden){
   const zoom=fieldMap.getZoom();
   // Centralizar/capturar GPS enquadra perto do chão (escala de ~10 m), sem afastar quem já está mais perto.
   const targetZoom=Math.max(GPS_CENTER_ZOOM,zoom);
   if(targetZoom!==zoom||fieldMap.getCenter().distanceTo([position.lat,position.lon])>=2){
    fieldMap.setView([position.lat,position.lon],targetZoom,{animate:false});
   }
  }
  if(googleMap&&!$('googleMap').hidden){
   const center={lat:position.lat,lng:position.lon},zoom=Math.max(GPS_CENTER_ZOOM,googleMap.getZoom()||GPS_CENTER_ZOOM);
   if(googleMap.moveCamera)googleMap.moveCamera({center,zoom});
   else{googleMap.setCenter(center);googleMap.setZoom(zoom);}
  }
  const stamp=new Date(position.timestamp).toLocaleTimeString('pt-BR');
  gpsStatus('Localização às '+stamp+' · precisão informada ±'+Math.round(position.accuracy)+' m'+(position.accuracy>30?' · precisão baixa; aguarde ao ar livre e tente novamente.':'.')+(placeTree?' Posição aplicada à árvore.':' Alfinete da árvore mantido onde você marcou.'));
 }catch(e){
  if(generation===gpsGeneration)gpsStatus('Não foi possível atualizar: '+e.message+'. A localização salva da árvore foi mantida.');
 }finally{gpsBusy=false;buttons.forEach((b,i)=>{b.disabled=false;b.textContent=labels[i];});}
}
$('gps').onclick=()=>refreshGPS(true);
for(const id of ['lat','lon'])$(id).oninput=drawPin;
async function dataurl(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(file);});}
async function loadImage(src){return new Promise((res,rej)=>{const img=new Image(),timer=setTimeout(()=>{img.onload=null;img.onerror=null;img.src='';rej(Error('A leitura da foto excedeu 20 s. O rascunho foi mantido. Tente novamente ou substitua a foto.'));},20000);img.onload=()=>{clearTimeout(timer);res(img);};img.onerror=()=>{clearTimeout(timer);rej(new Error('Imagem não suportada neste navegador. O original permanece no formulário.'));};img.src=src;});}
async function stamped(original,meta){const img=await loadImage(original),scale=Math.min(1,1800/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*scale);const ih=Math.round(img.height*scale),font=Math.max(12,Math.round(c.width/60)),band=font*7;c.height=ih+band;const x=c.getContext('2d');x.drawImage(img,0,0,c.width,ih);x.fillStyle='#163d30';x.fillRect(0,ih,c.width,band);x.fillStyle='white';x.font=`${font}px sans-serif`;const lines=[`CAMPO | ${meta.feeder||'Localidade não informada'} | Poste ${meta.pole||'não informado'}`,`Árvore: ${meta.lat??'sem GPS'}, ${meta.lon??'sem GPS'} | Localização: ${meta.locationMethod}`,`Foto recebida: ${new Date(meta.receivedAt).toLocaleString('pt-BR')}`,`GPS aparelho: ${meta.deviceGps?meta.deviceGps.lat.toFixed(6)+', '+meta.deviceGps.lon.toFixed(6)+' ±'+Math.round(meta.deviceGps.accuracy)+' m':'não coletado'}`,`Inspetor: ${meta.inspector||'não informado'} | Registro ${meta.recordId.slice(0,8)}`];lines.forEach((l,i)=>x.fillText(l,12,ih+font*(1.5+i*1.15),c.width-24));try{return c.toDataURL('image/jpeg',.9);}
 finally{c.width=c.height=0;img.removeAttribute('src');}
}
const attachPhotos=async e=>{const files=[...e.target.files];try{for(const f of files){if(f.size>20*1024*1024)throw new Error('Foto acima de 20 MB. Reduza a resolução.');photos.push({id:crypto.randomUUID(),name:f.name,mime:f.type,receivedAt:new Date().toISOString(),original:await dataurl(f),identify:photos.filter(p=>p.identify).length<5,organ:'auto'});}renderPhotos(true);await saveDraft();}catch(err){tell('Fotos: '+err.message);}e.target.value='';};
$('photos').onchange=attachPhotos;$('photoFiles').onchange=attachPhotos;$('takePhoto').onclick=()=>{const input=$('photos');input.setAttribute('capture','environment');input.value='';input.click();};$('choosePhotos').onclick=()=>$('photoFiles').click();
const MIN_INSPECTION_PHOTOS=3;
function inspectionPhotoCount(items){
 const originals=new Set();
 for(const photo of items){
  if(typeof photo.original==='string'&&photo.original)originals.add(photo.original);
  if(originals.size===MIN_INSPECTION_PHOTOS)break;
 }
 return originals.size;
}
function renderPhotoMinimum(){
 const status=$('photoMinimum');
 if(!status)return;
 if(editing){
  const remedida=edicaoRemedida(distanciasDoFormulario());
  status.hidden=!remedida;
  if(remedida){
   const novas=inspectionPhotoCount(window.CampoAtualizacao.novas(editBase,photos));
   status.textContent=novas===MIN_INSPECTION_PHOTOS?'Distância atualizada: 3 fotos novas anexadas. O cadastro passa a valer com a data de hoje.'
    :'Você mudou a distância da rede. Tire 3 fotos novas ('+novas+' de 3): o cadastro passa a valer com a data de hoje e o anterior fica no histórico.';
  }
  return;
 }
 status.hidden=false;
 const count=inspectionPhotoCount(photos);
 status.textContent=count===MIN_INSPECTION_PHOTOS
  ? 'Mínimo de 3 fotos atingido.'
  : count+' de 3 fotos anexadas. Anexe 3 fotos diferentes para salvar a nova inspeção, inclusive offline.';
}
function renderPhotos(framePhotoGps=false){renderPhotoMinimum();$('gallery').innerHTML=photos.map((p,i)=>`<figure><img data-gallery-photo="${i}" loading="lazy" decoding="async" alt="Foto ${i+1}"><div class="photo-controls"><label><input type="checkbox" data-plant="${i}" ${p.identify?'checked':''}> Usar na identificação</label><select data-organ="${i}" aria-label="Parte da planta na foto ${i+1}">${[['auto','Detectar parte'],['leaf','Folha'],['bark','Casca'],['flower','Flor'],['fruit','Fruto']].map(([v,l])=>`<option value="${v}" ${(p.organ||'auto')===v?'selected':''}>${l}</option>`).join('')}</select><button type="button" data-remove="${i}">Remover foto</button></div></figure>`).join('');$('gallery').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{photos.splice(Number(b.dataset.remove),1);plantIdentification=null;renderPhotos();renderPlantResult();scheduleDraft();});$('gallery').querySelectorAll('[data-gallery-photo]').forEach(img=>{const photo=photos[Number(img.dataset.galleryPhoto)];if(photo?.original)img.src=photo.original;});$('gallery').querySelectorAll('[data-plant]').forEach(b=>b.onchange=()=>{photos[Number(b.dataset.plant)].identify=b.checked;scheduleDraft();});$('gallery').querySelectorAll('[data-organ]').forEach(b=>b.onchange=()=>{photos[Number(b.dataset.organ)].organ=b.value;scheduleDraft();});window.CampoPhotoGps?.refresh(framePhotoGps);}

const cancelEdit=document.createElement('button');cancelEdit.type='button';cancelEdit.id='cancelEdit';cancelEdit.className='secondary';cancelEdit.textContent='Sair sem alterar nada';cancelEdit.hidden=true;$('form').querySelector('.draft-actions').prepend(cancelEdit);
async function reset(){if(typeof restoreInspectionClock==='function')restoreInspectionClock();gpsGeneration++;gpsStatus('');clearTimeout(draftTimer);const inspector=$('inspector').value,feeder=$('feeder').value;HTMLFormElement.prototype.reset.call($('form'));restoreFieldAccess();if(typeof CampoFieldSpanQuality!=='undefined')CampoFieldSpanQuality.restore(null);$('inspector').value=inspector;$('feeder').value=feeder;sharedContext={};photos=[];origin=null;editing=null;editBase=null;heightMeasurement=null;plantIdentification=null;window.CampoFieldPoleCheck?.restore(null);$('formtitle').textContent='Nova árvore';cancelEdit.hidden=true;$('gpsinfo').textContent='Localização ainda não coletada.';updateMapPosition();renderPhotos();renderPlantResult();plantFeedback('');refreshNetworks();await fieldDraftStore().discard();if(typeof setFieldBaseline==='function')setFieldBaseline();if(typeof paintInspectionClock==='function')paintInspectionClock();if(typeof renderCompletion==='function')renderCompletion();}
$('cancelEdit').onclick=async()=>{if(!editing)return;if(typeof fieldHasChanges==='function'&&fieldHasChanges()&&!confirm('Sair da edição sem salvar estas alterações? O cadastro original será mantido sem nenhuma mudança.'))return;await reset();renderRecords();view('records');tell('Edição cancelada. O cadastro original não foi alterado.');};
$('clearDraft').onclick=async()=>{if(confirm('Limpar o rascunho atual? Registros salvos serão mantidos.'))await reset();};
$('form').onsubmit=async e=>{e.preventDefault();if(fieldRestoring||formSaveBusy)return;formSaveBusy=true;clearTimeout(draftTimer);const button=e.submitter||$('form').querySelector('button[type="submit"]');if(!button){formSaveBusy=false;return;}button.disabled=true;let recordStored=false;$('formSaveStatus').textContent='Salvando a inspeção…';try{await checkpointDraft();
 if(window.CampoFieldPoleCheck)await window.CampoFieldPoleCheck.prepare();
 if(!editing){
  const missing=MIN_INSPECTION_PHOTOS-inspectionPhotoCount(photos);
  if(missing){
   const message=missing===1?'Falta 1 foto diferente para salvar esta inspeção.':'Faltam '+missing+' fotos diferentes para salvar esta inspeção.';
   $('formSaveStatus').textContent=message+' Rascunho salvo neste aparelho.';
   tell($('formSaveStatus').textContent);
   $('photoMinimum')?.scrollIntoView({block:'center'});
   return;
  }
 }
 else if(edicaoRemedida(read())){
  const missing=MIN_INSPECTION_PHOTOS-inspectionPhotoCount(window.CampoAtualizacao.novas(editBase,photos));
  if(missing>0){
   const message='Você mudou a distância da rede. '+(missing===1?'Falta 1 foto nova':'Faltam '+missing+' fotos novas')+' para salvar a atualização.';
   renderPhotoMinimum();
   $('formSaveStatus').textContent=message+' Rascunho salvo neste aparelho.';
   tell($('formSaveStatus').textContent);
   $('photoMinimum')?.scrollIntoView({block:'center'});
   return;
  }
 }
 const problems=CampoInspectionRules.formMissing(read());
 if(problems.length){
  const message='Complete para salvar: '+problems.map(problem=>problem.label).join(' · ')+'. Rascunho salvo neste aparelho.';
  $('formSaveStatus').textContent=message;tell(message);
  const key=problems[0].field;
  const first=$(key==='photos'?'takePhoto':key==='spanNetwork'&&$('spanNetwork').disabled?'span':key);
  first?.focus?.({preventScroll:true});first?.scrollIntoView?.({block:'center'});
  return;
 }
 if(typeof confirmDistanceReview==='function'&&!confirmDistanceReview())return;if(typeof confirmDuplicateReview==='function'&&!confirmDuplicateReview()){$('formSaveStatus').textContent='';return;}const v=structuredClone(read()),saveSignature=typeof fieldSignature==='function'?fieldSignature(v):null,old=records.find(r=>r.id===editing),id=editing||crypto.randomUUID(),now=new Date().toISOString();if(typeof CampoFieldSpanQuality!=='undefined')v.spanReference=await CampoFieldSpanQuality.prepare(v);const remedida=Boolean(v.editing&&v.editBase&&window.CampoAtualizacao?.remedida(v.editBase,v));if(remedida)v.photos=window.CampoAtualizacao.ordenar(v.editBase,v.photos);const annotated=[];for(const p of v.photos){$('formSaveStatus').textContent='Preparando foto '+(annotated.length+1)+' de '+v.photos.length+'…';await new Promise(resolve=>setTimeout(resolve,0));const meta={recordId:id,receivedAt:p.receivedAt,annotatedAt:now,lat:Number(v.lat),lon:Number(v.lon),locationMethod:v.origin?'GPS do aparelho com posição ajustável':'posição marcada no mapa ou coordenadas manuais',deviceGps:v.origin,feeder:v.feeder,pole:v.pole,inspector:v.inspector};const sameStamp=p.annotated&&p.metadata&&['recordId','receivedAt','lat','lon','locationMethod','feeder','pole','inspector'].every(k=>p.metadata[k]===meta[k])&&JSON.stringify(p.metadata.deviceGps)===JSON.stringify(meta.deviceGps);annotated.push({...p,metadata:sameStamp?p.metadata:meta,annotated:sameStamp?p.annotated:await stamped(p.original,meta)});}const rec={...v,id,editing:undefined,createdAt:remedida?now:old?.createdAt||v.createdAt||now,updatedAt:now,photos:annotated,syncStatus:'pending',schemaVersion:2,formValidation:1,measurements:typeof measurementProvenance==='function'?measurementProvenance(v):null};delete rec.pruningPost;delete rec.editBase;if(v.editBase?.rua){if(rec.origin)rec.measurements={...rec.measurements,streetView:v.editBase.rua};else rec.origin=v.editBase.rua;}if(typeof automaticIdentificationFlag==='function')automaticIdentificationFlag(rec);await (window.CampoLocalHistory?window.CampoLocalHistory.put(rec):req('records','readwrite',s=>s.put(rec)));recordStored=true;editing=id;sharedContext.createdAt=rec.createdAt;await req('meta','readwrite',s=>s.put({inspector:v.inspector,feeder:v.feeder},'context'));const localIndex=records.findIndex(r=>r.id===id);const summary=localRecordSummary(rec);if(localIndex<0)records.push(summary);else records[localIndex]=summary;const changedDuringSave=saveSignature!==null&&typeof fieldSignature==='function'&&fieldSignature()!==saveSignature;if(changedDuringSave){editing=id;sharedContext.createdAt=rec.createdAt;$('formtitle').textContent='Editar registro';await checkpointDraft();}else if(button.dataset.afterSave==='keep'){restore({...rec,editing:id});await checkpointDraft();}else await reset();renderRecords();if(typeof sharedCycle==='function')setTimeout(()=>sharedCycle(),50);if(button.dataset.afterSave==='sync'){view('records');void syncGooglePending(id).catch(error=>tell('Envio pendente: '+error.message));}else if(button.dataset.afterSave==='zip'){view('records');exportRecordsZip([rec]);}else if(syncAutomatic&&navigator.onLine){if(syncDestination==='google'&&driveConnected)setTimeout(()=>syncGooglePending(),500);else if(syncDestination==='microsoft'&&syncAccount)setTimeout(()=>syncPending(false),500);}if(changedDuringSave){$('formSaveStatus').textContent='A versão foi salva. Novas alterações feitas durante o salvamento permanecem neste formulário, sem serem descartadas.';tell($('formSaveStatus').textContent);}else if(button.dataset.afterSave==='keep'){$('formSaveStatus').textContent='Inspeção salva neste aparelho. Este formulário continua aberto para edição.';tell('Inspeção salva sem sair do formulário.');}else{$('formSaveStatus').textContent='Inspeção salva neste aparelho.';tell(typeof completionProblems==='function'&&completionProblems(rec).length?'Inspeção salva no aparelho. '+explainMissing(rec):'Inspeção e fotos salvas neste aparelho. Pendentes e confirmações ficam em Mapeamentos. Próxima árvore pronta.');}if(typeof CampoSpanQuality!=='undefined'){const warning=CampoSpanQuality.alert(CampoSpanQuality.read(rec));if(warning){$('formSaveStatus').textContent+=' '+warning;tell($('formSaveStatus').textContent);}}if(v.pruningPost)window.CampoPruningPoints?.recordSaved(rec,v.pruningPost,!editing&&!button.dataset.afterSave);}catch(err){$('formSaveStatus').textContent=(recordStored?'A inspeção foi gravada, mas não foi possível concluir a tela: ':'Não foi possível salvar a inspeção: ')+err.message+' O formulário continua aberto.';tell($('formSaveStatus').textContent);try{await checkpointDraft();$('formSaveStatus').textContent+=' Rascunho preservado neste aparelho.';}catch{$('formSaveStatus').textContent+=' Não foi possível confirmar o rascunho. Mantenha esta aba aberta.';}}finally{formSaveBusy=false;button.disabled=false;}};
let recordsPage=0;const RECORD_PAGE_SIZE=50;
function renderRecords(){const activeCount=records.filter(r=>!r.deletedRemote&&!(typeof sharedTrees!=='undefined'&&sharedTrees.get(r.id)?.sharedDeleted)).length;$('count').textContent=activeCount;$('navcount').textContent=activeCount;renderInspectionPins();renderSyncStatus();const q=$('search').value.toLowerCase(),list=records.filter(r=>!r.deletedRemote&&!(typeof sharedTrees!=='undefined'&&sharedTrees.get(r.id)?.sharedDeleted)&&(typeof completionRecordVisible!=='function'||completionRecordVisible(r))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).filter(r=>[r.pole,r.feeder,r.species,r.id].join(' ').toLowerCase().includes(q));const total=list.length,pages=Math.max(1,Math.ceil(total/RECORD_PAGE_SIZE));recordsPage=Math.min(recordsPage,pages-1);const page=list.slice(recordsPage*RECORD_PAGE_SIZE,(recordsPage+1)*RECORD_PAGE_SIZE);$('recordlist').innerHTML=total?page.map(r=>`<article class="record"><label class="record-select"><input type="checkbox" data-select-record="${esc(r.id)}" aria-label="Selecionar registro de ${esc(r.species||'árvore')}"><span>Selecionar</span></label><div><h3>${esc(r.species|| (r.grouped==='sim'?'Vegetação agrupada':'Árvore'))} · ${esc(r.pole||'Poste sem ID')}</h3><p>${esc(r.feeder)} · ${esc(r.height||'—')} m · Poda: ${esc(r.poda||'não avaliada')}</p><small>${new Date(r.createdAt).toLocaleString('pt-BR')} · ${r.photos.length} foto(s) · ${esc(syncLabel(r))}</small></div><div class="record-actions"><button data-edit="${r.id}" class="secondary">Editar</button><button data-sync-record="${r.id}" class="secondary" ${driveBusy?'disabled':''}>${typeof completionProblems==='function'&&completionProblems(r).length?'Preencher pendências':receiptValid(r)?'Sincronizado ✓':'Sincronizar'}</button><button data-zip-record="${r.id}" class="secondary">ZIP individual</button></div></article>`).join(''):'<article><h3>Nenhuma inspeção encontrada</h3><p>Os registros salvos aparecerão aqui.</p></article>';$('recordsPageStatus').textContent=total+' cadastro(s) · página '+(recordsPage+1)+' de '+pages;$('recordsPrevious').disabled=recordsPage===0;$('recordsNext').disabled=recordsPage+1>=pages;if(typeof bindRecordActions==='function')bindRecordActions();if(typeof renderReliability==='function')renderReliability();if(typeof renderCompletion==='function')renderCompletion();$('recordlist').querySelectorAll('[data-edit]').forEach(b=>b.onclick=async()=>{if(photos.length||$('lat').value||typeof fieldHasChanges==='function'&&fieldHasChanges()){if(!confirm('Abrir registro salvo e substituir o rascunho atual?'))return;}try{
 const r=await readLocalRecord(b.dataset.edit);
 if(!r||r.deletedRemote||(typeof sharedTrees!=='undefined'&&sharedTrees.get(r.id)?.sharedDeleted))throw Error('Cadastro local indisponível. Atualize a lista.');
 restore({...r,editing:r.id});view('inspect');scheduleDraft();window.scrollTo({top:0,behavior:'smooth'});
 }catch(error){tell(error.message);}});}
const recordPager=document.createElement('div');recordPager.className='record-pager';recordPager.innerHTML='<button type="button" id="recordsPrevious" class="secondary">Anterior</button><span id="recordsPageStatus" role="status"></span><button type="button" id="recordsNext" class="secondary">Próxima</button>';$('recordlist').after(recordPager);$('recordsPrevious').onclick=()=>{recordsPage=Math.max(0,recordsPage-1);renderRecords();};$('recordsNext').onclick=()=>{recordsPage++;renderRecords();};let recordsSearchTimer;$('search').oninput=()=>{clearTimeout(recordsSearchTimer);recordsPage=0;recordsSearchTimer=setTimeout(renderRecords,150);};
function download(content,type,name){const u=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}
$('export').onclick=async()=>{
 const button=$('export'),snapshot=records.slice(),date=new Date().toISOString();
 button.disabled=true;
 try{
  const parts=[JSON.stringify({application:'Campo',schemaVersion:1,exportedAt:date}).slice(0,-1)+',"records":['];
  for(const [index,summary] of snapshot.entries()){
   const record=await readLocalSnapshot(summary);
   if(!record)throw Error('Um cadastro mudou durante o backup. Gere o arquivo novamente.');
   parts.push(new Blob([index?',':'',JSON.stringify(record)]));
  }
  parts.push(']}');
  download(new Blob(parts,{type:'application/json'}),'application/json','campo-backup-'+date.slice(0,10)+'.json');
  tell('Backup gerado com fotos originais, fotos anotadas e metadados. Registros continuam pendentes de envio.');
 }catch(error){tell('Backup não concluído: '+error.message);}
 finally{button.disabled=false;}
};
$('csv').onclick=()=>{const cols=['id','createdAt','updatedAt',...fields,'syncStatus'];const cell=v=>'"'+String(v??'').replace(/^[=+@\t\r]/,"'"+'$&').replace(/"/g,'""')+'"';download('\uFEFF'+[cols.map(cell).join(';'),...records.map(r=>cols.map(k=>cell(r[k])).join(';'))].join('\r\n'),'text/csv;charset=utf-8','campo-inspecoes.csv');};
$('saveconfig').onclick=async()=>{if(!$('sharepoint').reportValidity())return;await req('meta','readwrite',s=>s.put($('sharepoint').value,'sharepoint'));tell('Destino anotado. Integração de envio ainda não conectada.');};
async function storage(){if(navigator.storage?.estimate){const s=await navigator.storage.estimate(),persisted=await navigator.storage.persisted();$('storageinfo').textContent=`Uso estimado: ${(s.usage/1048576).toFixed(1)} MB / quota ${(s.quota/1048576).toFixed(0)} MB. ${persisted?'Persistência concedida.':'Persistência não concedida: mantenha backups.'}`;}else $('storageinfo').textContent='Estimativa de armazenamento indisponível.';}
$('persist').onclick=async()=>{try{const ok=await navigator.storage?.persist?.();tell(ok?'Armazenamento persistente concedido.':'Navegador não concedeu persistência. Continue exportando backups.');await storage();}catch(e){tell(e.message);}};
function connectivity(){$('connection').textContent=navigator.onLine?'Online · dados locais':'Offline · dados locais';}window.addEventListener('online',connectivity);window.addEventListener('offline',connectivity);connectivity();
// Service-worker registration and safe mandatory updates live in app-updates.js.
function calculateHeight(d,b,t){if(![d,b,t].every(Number.isFinite)||d<=0||Math.abs(b)>=85||Math.abs(t)>=85||t<=b)return null;const h=d*(Math.tan(t*Math.PI/180)-Math.tan(b*Math.PI/180));return h>0?h:null;}
function calc(){const v=['distance','baseangle','topangle'].map(id=>$(id).value===''?NaN:Number($(id).value)),h=calculateHeight(...v);$('result').textContent=h===null?'— m':h.toFixed(1)+' m';$('applyheight').disabled=h===null;if(typeof refreshMeasurementQuality==='function')refreshMeasurementQuality(h);return h;}
for(const id of ['distance','baseangle','topangle'])$(id).oninput=calc;
function resetHeightCaptures(){if(typeof resetCaptureQuality==='function')resetCaptureQuality();if(typeof invalidateGroundDistance==='function')invalidateGroundDistance();for(const id of ['baseangle','topangle'])$(id).value='';$('capturebase').textContent='Capturar base';$('capturetop').textContent='Capturar topo';calc();$('sensorinfo').textContent='Capture a base e o topo da mesma posição. A inspeção ainda não foi alterada.';}
$('measure').onclick=()=>{resetHeightCaptures();$('measurement').showModal();};
$('repeatHeight').onclick=resetHeightCaptures;
function stopCamera(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;window.removeEventListener('deviceorientation',orientation);liveAngle=null;if(typeof resetAngleSamples==='function')resetAngleSamples();}
$('closemeasure').onclick=()=>{$('measurement').close();stopCamera();};$('measurement').addEventListener('close',stopCamera);
function orientation(e){if(typeof processAngleSample==='function')processAngleSample(e);}
$('startcamera').onclick=async()=>{stopCamera();try{if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function'){if(await DeviceOrientationEvent.requestPermission()!=='granted')throw new Error('Permissão do sensor recusada');}window.addEventListener('deviceorientation',orientation);stream=typeof rearHeightCamera==='function'?await rearHeightCamera():await navigator.mediaDevices.getUserMedia({video:{facingMode:{exact:'environment'}},audio:false});if(stream.getVideoTracks()[0]?.getSettings?.().facingMode==='user')throw Error('Selecione a câmera traseira para medir a inclinação');$('video').srcObject=stream;if(typeof resetHeightCameraZoom==='function')resetHeightCameraZoom();$('sensorinfo').textContent='Câmera ativa. Aguardando leitura do sensor; mantenha o aparelho em pé.';}catch(e){stopCamera();$('sensorinfo').textContent='Câmera/sensor: '+e.message+'. Você pode digitar os ângulos.';}};
for(const [button,input]of [['capturebase','baseangle'],['capturetop','topangle']])$(button).onclick=()=>captureStableAngle(input,button);
$('applyheight').onclick=()=>{const h=calc();if(h===null){$('sensorinfo').textContent='Preencha distância positiva e ângulos válidos; topo acima da base.';return;}$('height').value=h.toFixed(1);heightMeasurement={method:'tangent',angleQuality:typeof angleCaptureQuality==='undefined'?null:{...angleCaptureQuality},distanceMeasurement:{...distanceMeasurement},horizontalDistance:Number($('distance').value),baseAngle:Number($('baseangle').value),topAngle:Number($('topangle').value),measuredAt:new Date().toISOString(),confirmedByInspector:true,validated:false};scheduleDraft();$('measurement').close();};
$('height').oninput=()=>{heightMeasurement=null;};
window.addEventListener('DOMContentLoaded',()=>init().catch(e=>{$('fieldStartupStatus').textContent='Não foi possível concluir a abertura: '+e.message; $('fieldStartupStatus').hidden=false;}));

$('saveDraftOnly').onclick=async()=>{const button=$('saveDraftOnly');button.disabled=true;try{clearTimeout(draftTimer);await checkpointDraft();$('formSaveStatus').textContent='Rascunho salvo e conferido neste aparelho. Formulário e fotos mantidos abertos.';}catch(e){$('formSaveStatus').textContent='Não foi possível confirmar o rascunho: '+e.message+' Mantenha esta aba aberta.';}finally{button.disabled=false;}};
