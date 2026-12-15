'use strict';
let packageAccessState='idle',packageOpening=null,finishPackageOpening=null;
function handlePackageBusy(message){finishPackageOpening?.();packageReady=false;packageAccessState='blocked';clearTimeout(queryTimer);if(packageWorker){packageWorker.terminate();packageWorker=null;}$('retryNetworkAccess').hidden=false;$('networkImportStatus').textContent=message;$('mapstatus').textContent=message;tell(message);}
function suspendPackageAccess(){if(!packageWorker||!packageReady||packageAccessState==='pausing')return;packageReady=false;packageAccessState='pausing';clearTimeout(queryTimer);packageWorker.postMessage({action:'pause'});}
function handlePackagePaused(){packageReady=false;packageAccessState='paused';if(document.visibilityState!=='hidden')resumePackageAccess();}
function markPackageAccessReady(){finishPackageOpening?.();packageAccessState='ready';$('retryNetworkAccess').hidden=true;if(document.visibilityState==='hidden')suspendPackageAccess();}
function resumePackageAccess(config){
 if(packageOpening)return packageOpening;
 if(document.visibilityState==='hidden'||packageAccessState==='pausing')return Promise.resolve();
 packageAccessState='opening';
 $('retryNetworkAccess').disabled=true;
 packageOpening=(async()=>{
  try{
   const latest=config||await req('meta','readonly',s=>s.get('gpkgConfig'));
   if(!latest){packageAccessState='idle';$('networkImportStatus').textContent='Selecione o GPKG ou ZIP para preparar a base neste aparelho.';return;}
   packageConfig=latest;networkMapping=latest.mapping;packageReady=false;
   ensurePackageWorker();
   $('networkImportStatus').textContent='Retomando a base local…';
   await new Promise(resolve=>{
    const timeout=setTimeout(()=>{$('mapstatus').textContent='A rede salva ainda está abrindo neste aparelho… ela aparece sozinha ao terminar.';$('retryNetworkAccess').hidden=false;finishPackageOpening?.();},25000);
    finishPackageOpening=()=>{clearTimeout(timeout);finishPackageOpening=null;resolve();};
    try{packageWorker.postMessage({action:'restore',config:latest});}
    catch(error){handlePackageBusy(error.message);}
   });
  }catch(error){handlePackageBusy('Não foi possível retomar: '+error.message);}
  finally{$('retryNetworkAccess').disabled=false;}
 })().finally(()=>{packageOpening=null;});
 return packageOpening;
}
$('retryNetworkAccess').onclick=()=>fieldRecovery?$('recoveryOpenNetwork').click():resumePackageAccess();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')suspendPackageAccess();else if(!fieldRecovery&&['paused','blocked'].includes(packageAccessState))resumePackageAccess();});
window.addEventListener('pagehide',()=>{finishPackageOpening?.();if(packageWorker){packageWorker.terminate();packageWorker=null;}packageReady=false;packageAccessState='paused';});
window.addEventListener('pageshow',e=>{if(e.persisted&&packageConfig&&!fieldRecovery)resumePackageAccess();});
