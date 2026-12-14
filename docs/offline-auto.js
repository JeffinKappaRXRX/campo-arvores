'use strict';
// One resumable area per device. Default preparation is 30 km around the work region.
let streetAutomationReady=false,streetAutoEnabled=true,streetAutoTimer=null,streetAutoDue=0,streetAutoRunning=false;
let streetConnectionOnline=null,streetConnectivityBusy=false,streetConnectionTimer=null,streetModeSerial=0,streetModeQueue=Promise.resolve(),streetManualMode=false,streetHybridFailedAt=0,streetHybridErrorCount=0,streetLastGpsCheck=0;
function streetWorkCenter(){
 const gps=(typeof liveGPSPosition==='function'?liveGPSPosition():null)||origin;
 if(gps&&Number.isFinite(gps.lat)&&Number.isFinite(gps.lon)&&Math.abs(gps.lat)<=85&&Math.abs(gps.lon)<=180)return {lat:gps.lat,lng:gps.lon};
 const lat=$('lat').value===''?NaN:Number($('lat').value),lng=$('lon').value===''?NaN:Number($('lon').value);
 if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=85&&Math.abs(lng)<=180)return {lat,lng};
 const b=packageConfig?.bounds;if(b&&b.north-b.south<.6&&b.east-b.west<.6)return {lat:(b.north+b.south)/2,lng:(b.east+b.west)/2};
 if(b&&(b.north-b.south>=.6||b.east-b.west>=.6)&&fieldMap?.getZoom()<10)return null;
 const p=fieldMap?.getCenter();return p&&Math.abs(p.lat)<=85?{lat:p.lat,lng:((p.lng+180)%360+360)%360-180}:null;
}
function streetAreaReady(center){
 if(!center||!offlineStreets||offlineStreets.partial||offlineStreets.radius<30)return false;
 const b=offlineStreets.bounds,margin=.015;if(!b)return false;
 return streetContains({south:b.south+margin,north:b.north-margin,west:b.west+margin,east:b.east-margin},center);
}
function paintStreetPreparation(){
 const state=$('streetPreparedState');if(!state)return;
 state.textContent=streetsBusy?'Preparando…':offlineStreets?.partial?'Parcial':offlineStreets?.radius>=30?'30 km salvos':offlineStreets?offlineStreets.radius+' km salvos':'30 km automáticos';
}
function queueStreetPreparation(reason='',delay=5000){
 if(!streetAutomationReady||!streetAutoEnabled)return;
 const due=Date.now()+delay;
 if(streetAutoTimer!==null&&streetAutoDue<=due)return;
 clearTimeout(streetAutoTimer);streetAutoDue=due;
 streetAutoTimer=setTimeout(()=>{
  streetAutoTimer=null;
  void prepareAutomaticStreets().catch(error=>{
   $('streetStatus').textContent='Preparação aguardando nova tentativa: '+error.message;
   queueStreetPreparation('falha local',60000);
  });
 },delay);
}
async function prepareAutomaticStreets(){
 if(streetAutoRunning||!streetAutoEnabled||!streetAutomationReady||document.hidden||!navigator.onLine)return;
 if(!streetsInitialized)return;
 if((typeof fieldStartupPhase!=='undefined'&&fieldStartupPhase)||streetsBusy||streetDownloadPromise||networkImportBusy||centralNetworkBusy||document.getElementById('appUpdateDialog')?.open){queueStreetPreparation('aguardando operação',10000);return;}
 if(!streetJobPending&&streetAreaReady(streetWorkCenter()))return;
 streetAutoRunning=true;
 try{
  // A peer tab may have completed the area while this tab was waiting.
  const saved=await req('meta','readonly',s=>s.get('offlineStreets'));if(saved&&saved.savedAt!==offlineStreets?.savedAt)offlineStreets=saved;
  const job=await req('meta','readonly',s=>s.get('streetDownloadJob')),center=streetWorkCenter();
  streetJobPending=Boolean(job);paintStreetPreparation();
  if(job){
   if(job.blocked&&!/origem não autorizada/i.test(job.lastError||''))return;
   if(job.retryAt>Date.now()){queueStreetPreparation('aguardando tentativa',job.retryAt-Date.now());return;}
   await downloadStreetArea(true,{automatic:true});return;
  }
  if(streetAreaReady(center))return;
  if(!center){$('streetStatus').textContent='Aguardando a região de trabalho: use o GPS ou aproxime o mapa. As ruas de 30 km começam a baixar automaticamente.';return;}
  const radius=offlineStreets?30:5;
  await downloadStreetArea(false,{automatic:true,center,radius});
 }finally{streetAutoRunning=false;paintStreetPreparation();}
}
function streetWorkPositionChanged(){
 if(Date.now()-streetLastGpsCheck<60000)return;streetLastGpsCheck=Date.now();
 if(!streetAreaReady(streetWorkCenter()))queueStreetPreparation('região do GPS',10000);
}
function streetBasemapChanged(automatic){if(!automatic)streetManualMode=true;}
function applyMapConnectivity(){
 if(!streetAutomationReady||!fieldMap)return Promise.resolve();
 const serial=++streetModeSerial;
 streetModeQueue=streetModeQueue.catch(()=>{}).then(async()=>{
  if(serial!==streetModeSerial)return;
  const hybrid=navigator.onLine&&streetConnectionOnline!==false;
  if(hybrid&&streetManualMode)return;
  const target=hybrid?'xyz':'streets';
  if($('basemap').value!==target){
   $('basemap').value=target;
   await $('basemap').onchange({automatic:true});
  }else if(target==='streets')renderStreets();
 });return streetModeQueue;
}
async function setStreetConnection(hybrid){
 streetConnectionOnline=hybrid;
 if(!hybrid)streetManualMode=false;
 await applyMapConnectivity();
 if(navigator.onLine)queueStreetPreparation(hybrid?'conexão disponível':'preparar ruas sem híbrido');
}
function reportHybridTileFailure({immediate=false}={}){
 if(!immediate&&++streetHybridErrorCount<3)return;
 streetHybridFailedAt=Date.now();streetHybridErrorCount=0;
 void setStreetConnection(false);
}
function reportHybridTileSuccess(){
 streetHybridFailedAt=0;streetHybridErrorCount=0;
}
async function probeHybridAccess(){
 if(!streetHybridFailedAt)return true;
 if(Date.now()-streetHybridFailedAt<15000)return false;
 const center=fieldMap.getCenter(),z=Math.min(18,Math.max(1,fieldMap.getZoom())),n=2**z,lat=Math.max(-85,Math.min(85,center.lat))*Math.PI/180;
 const x=Math.floor((center.lng+180)/360*n),y=Math.floor((1-Math.asinh(Math.tan(lat))/Math.PI)/2*n);
 const url=($('xyzUrl').value.trim()||DEFAULT_XYZ).replace('{z}',z).replace('{x}',x).replace('{y}',y);
 return new Promise(resolve=>{
  const image=new Image();
  const finish=ok=>{clearTimeout(timer);image.onload=image.onerror=null;streetHybridFailedAt=ok?0:Date.now();resolve(ok);};
  const timer=setTimeout(()=>finish(false),6000);
  image.onload=()=>finish(true);image.onerror=()=>finish(false);image.src=url;
 });
}
async function checkStreetConnectivity(){
 if(!streetAutomationReady||document.hidden||streetConnectivityBusy)return;
 if(!navigator.onLine){await setStreetConnection(false);return;}
 streetConnectivityBusy=true;
 try{
  const hybrid=await probeHybridAccess();
  await setStreetConnection(navigator.onLine&&hybrid);
 }finally{streetConnectivityBusy=false;}
}
async function initStreetAutomation(){
 if(streetAutomationReady)return;
 streetAutomationReady=true;
 $('xyzUrl').value=(await req('meta','readonly',s=>s.get('xyzUrl')))||DEFAULT_XYZ;
 // Start the background before the local network package opens. A previous GPS move
 // does not indicate a failure of the hybrid service.
 if(window.CampoMapGuard?.previous?.includes('fundo'))streetHybridFailedAt=Date.now()-15001;
 await setStreetConnection(navigator.onLine&&!streetHybridFailedAt);
 void checkStreetConnectivity();
 streetAutoEnabled=(await req('meta','readonly',s=>s.get('autoStreetPreparation')))!==false;
 const control=$('autoStreetPreparation');if(control){
  control.checked=streetAutoEnabled;
  control.onchange=async()=>{
   streetAutoEnabled=control.checked;
   await req('meta','readwrite',s=>s.put(streetAutoEnabled,'autoStreetPreparation'));
   if(streetAutoEnabled)queueStreetPreparation('ativado',0);
   else{clearTimeout(streetAutoTimer);streetAutoTimer=null;}
  };
 }
 paintStreetPreparation();
 fieldMap.on('moveend',()=>{if(!streetAreaReady(streetWorkCenter()))queueStreetPreparation('região no mapa',8000);});
 queueStreetPreparation('abrir aplicativo',3000);
 streetConnectionTimer=setInterval(()=>{void checkStreetConnectivity();queueStreetPreparation('verificação',12000);},20000);
}
window.addEventListener('offline',()=>{void setStreetConnection(false);});
window.addEventListener('online',()=>{
 if(streetHybridFailedAt)streetHybridFailedAt=Date.now()-15001;
 void checkStreetConnectivity();queueStreetPreparation('reconexão',1000);
});
window.addEventListener('focus',()=>{void checkStreetConnectivity();queueStreetPreparation('voltar ao aplicativo');});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){void checkStreetConnectivity();queueStreetPreparation('retomar aplicativo');}});
