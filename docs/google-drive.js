'use strict';
let syncDestination='google',driveConnected=false,driveBusy=false,driveConsolidation=false,driveCheckPromise=null,driveConnectionEpoch=0;const activeDriveControllers=new Set();
function consolidatedValid(r){return r.consolidatedReceipt?.version===r.updatedAt&&Boolean(r.consolidatedReceipt?.confirmedAt);}
function receiptValid(r){return r.googleReceipt?.version===r.updatedAt&&Boolean(r.googleReceipt.confirmedAt);}
function driveRecordInactive(r){return r.deletedRemote||typeof sharedTrees!=='undefined'&&sharedTrees.get(r.id)?.sharedDeleted;}
function pendingForTarget(r){if(driveRecordInactive(r))return false;if(typeof completionProblems==='function'&&completionProblems(r).length)return true;return syncDestination==='google'?!receiptValid(r):r.syncStatus!=='synced'||!r.syncReceipt?.confirmedAt;}
function driveFeedback(t,error=false){$('driveFeedback').textContent=t;$('driveFeedback').classList.toggle('error',error);}
function renderGoogleStatus(){if(!$('driveNow'))return;const pending=records.filter(pendingForTarget);$('pendingCount').textContent=pending.length;$('sendPending').textContent=pending.length;$('sendPhotos').textContent=pending.reduce((n,r)=>n+(r.photos?.length||0),0);$('sendDone').textContent=records.length-pending.length;$('driveNow').disabled=driveBusy||syncBusy||typeof identificationBatchBusy!=='undefined'&&identificationBatchBusy||!pending.length||!navigator.onLine;$('driveBadge').textContent=!navigator.onLine?'Offline · salvo no aparelho':driveBusy?'Enviando…':driveConnected?'Conexão verificada':'Conexão não confirmada';$('checkDrive').disabled=driveBusy;}
async function driveAPI(path,body,raw=null){const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),100000);activeDriveControllers.add(abort);try{if(!navigator.onLine)throw Object.assign(Error('Sem internet. Os dados continuam salvos no aparelho.'),{code:'OFFLINE'});const url=path.startsWith('/api/')?path:'/api/drive/'+path;const response=raw?await fetch(url+'?'+raw.query,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/octet-stream'},body:raw.bytes,signal:abort.signal}):await fetch(url,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,signal:abort.signal});let data;try{data=await response.json();}catch(e){throw Object.assign(Error('Resposta não reconhecida. Confira conexão e sessão do app.'),{status:response.status});}if(!response.ok)throw Object.assign(Error(data.error||'Envio indisponível.'),{status:response.status,code:data.code,retryable:data.retryable});return data;}catch(e){if(!navigator.onLine)throw Object.assign(Error('Conexão interrompida. Os dados continuam salvos no aparelho.'),{code:'OFFLINE'});throw e;}finally{clearTimeout(timer);activeDriveControllers.delete(abort);}}
function driveRetryable(e){return navigator.onLine&&e.code!=='OFFLINE'&&e.retryable!==false&&(e.name==='AbortError'||e instanceof TypeError||[429,502,503,504].includes(e.status));}
// Foto vai em binário (25% menos dados que base64). Servidor antigo responde "Use JSON." e o app volta sozinho para o formato anterior.
let driveBinaryOff=false;
async function driveSendFile(meta,bytes){
 if(!driveBinaryOff){try{return await driveAPI('file',null,{query:new URLSearchParams(meta).toString(),bytes});}catch(e){if(!(e.status===400&&/Use JSON/i.test(e.message)))throw e;driveBinaryOff=true;}}
 return driveAPI('file',{...meta,base64:toBase64(bytes)});
}
async function driveFileWithRetry(meta,bytes){for(let attempt=0;;attempt++){try{const result=await driveSendFile(meta,bytes);if(navigator.onLine)driveConnected=true;return result;}catch(e){driveConnected=false;renderSyncStatus();if(attempt>=2||!driveRetryable(e))throw e;driveFeedback('Envio sem confirmação. Nova tentativa '+(attempt+2)+'/3 em '+(attempt+1)*3+' s; cadastro preservado.');await new Promise(resolve=>setTimeout(resolve,(attempt+1)*3000));if(!navigator.onLine)throw Object.assign(Error('Sem internet. Envio será retomado ao reconectar.'),{code:'OFFLINE'});}}}
async function checkDrive(){if(driveCheckPromise)return driveCheckPromise;driveCheckPromise=checkDriveOnce();try{return await driveCheckPromise;}finally{driveCheckPromise=null;}}
async function checkDriveOnce(){const epoch=driveConnectionEpoch;if(!navigator.onLine){driveConnected=false;driveFeedback('Sem internet. Registros e fotos permanecem neste aparelho.');renderSyncStatus();return;}try{const result=await driveAPI(typeof adminAllowed!=='undefined'&&adminAllowed?'/api/admin/drive/status':'status');if(epoch!==driveConnectionEpoch||!navigator.onLine)return;driveConnected=result.connected===true;driveConsolidation=result.consolidation===true;if(typeof applyRepositoryDeletions==='function'&&result.deletedIds?.length)await applyRepositoryDeletions(result.deletedIds);$('consolidatedState').textContent=driveConsolidation?'Excel único ativo. Cadastros novos entram após confirmação; edições atualizam a mesma linha.':'Excel único ainda precisa da atualização do receptor no Apps Script. As pastas individuais continuam funcionando.';$('consolidateNow').hidden=!driveConsolidation;if(result.consolidatedUrl){$('consolidatedLink').href=result.consolidatedUrl;$('consolidatedLink').hidden=false;}$('driveState').textContent=driveConnected?'Destino pronto. Sincronize os cadastros sem login Google.':'Google Drive ainda não configurado. Avise o responsável pelo aplicativo.';driveFeedback(driveConnected?'Conexão verificada. Envie os pendentes para confirmar os arquivos.':'Nenhum arquivo enviado ao Google Drive. Configure o receptor primeiro.');}catch(e){driveConnected=false;$('driveState').textContent='Conexão com o receptor não confirmada. Os cadastros continuam no aparelho.';driveFeedback(e.name==='AbortError'?'Verificação excedeu o tempo. Tente novamente.':e.message,true);}renderSyncStatus();}
async function initDrive(){syncDestination='google';await req('meta','readwrite',s=>s.put('google','syncDestination'));$('syncDestination').value=syncDestination;showSyncDestination();await checkDrive();if(driveConnected&&syncAutomatic&&records.some(r=>!driveRecordInactive(r)&&(!receiptValid(r)||(driveConsolidation&&!consolidatedValid(r)))))setTimeout(()=>syncGooglePending(),1200);}
function showSyncDestination(){$('googleConnection').hidden=syncDestination!=='google';$('microsoftConnection').hidden=syncDestination!=='microsoft';$('microsoftDetails').hidden=syncDestination!=='microsoft';$('syncAuto').checked=syncAutomatic;renderSyncStatus();}
$('syncDestination').onchange=async()=>{if(syncBusy||driveBusy){$('syncDestination').value=syncDestination;return;}syncDestination=$('syncDestination').value;await req('meta','readwrite',s=>s.put(syncDestination,'syncDestination'));showSyncDestination();};
$('checkDrive').onclick=checkDrive;
function uploadMetadata(r,files){const {photos,syncStatus,syncProgress,syncReceipt,syncError,syncAttemptAt,syncFinishedAt,googleProgress,googleReceipt,consolidatedReceipt,...metadata}=r;return {...metadata,exportedAt:r.updatedAt,photos:(photos||[]).map(p=>({id:p.id,name:p.name,receivedAt:p.receivedAt,metadata:p.metadata||null,original:files.find(f=>f.name.startsWith(stableId(p.id)+'_original.'))?.name,georreferenced:files.find(f=>f.name===stableId(p.id)+'_georreferenciada.jpg')?.name}))};}
function driveFiles(r){const files=photoFileEntries(r),encode=new TextEncoder();const metadata=[{name:'inspecao.xlsx',bytes:CampoExports.xlsx([r]),mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'},{name:'inspecao.kml',bytes:encode.encode(CampoExports.kml([r])),mime:'application/vnd.google-earth.kml+xml'},{name:'metadados.json',bytes:encode.encode(JSON.stringify(uploadMetadata(r,files),null,2)),mime:'application/json'}];
 return [...files,...metadata.map(file=>({...file,size:file.bytes.length,bytes:()=>file.bytes,base64:()=>toBase64(file.bytes)}))];
}
function toBase64(bytes){let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(binary);}
async function uploadDriveRecord(record,onProgress=()=>{}){if(typeof completionProblems==='function'&&completionProblems(record).length)throw Object.assign(Error(explainMissing(record)),{code:'INCOMPLETE'});record.syncStatus='sending';record.syncError=null;record.syncAttemptAt=new Date().toISOString();await saveSyncSnapshot(record);if(typeof renderReliability==='function')renderReliability(record);const files=driveFiles(record);if(files.some(f=>f.size>20*1024*1024))throw Error('Há arquivo acima de 20 MB. Reduza a foto, edite e salve a inspeção.');let progress=record.googleProgress;if(progress?.version!==record.updatedAt)progress={version:record.updatedAt,files:{}};record.googleProgress=progress;let done=0,folder;
 let saving=Promise.resolve();
 const sendOne=async file=>{let receipt=progress.files[file.name];if(!receipt){onProgress(done,files.length,file.name,true);const bytes=file.bytes();receipt=await driveFileWithRetry({recordId:record.id,version:record.updatedAt,name:file.name},bytes);if(receipt.size!==bytes.length||!receipt.id)throw Error('Tamanho não confirmado: '+file.name);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(receipt.sha256!==hash)throw Error('Conteúdo não confirmado: '+file.name);progress.files[file.name]=receipt;saving=saving.then(()=>saveSyncSnapshot(record));await saving;}folder=folder||receipt;onProgress(++done,files.length,file.name);};
 // O primeiro arquivo vai sozinho (cria a pasta do cadastro no Drive); os demais sobem 2 de cada vez.
 const order=[...files];if(order.length&&!order.some(f=>progress.files[f.name]))await sendOne(order.shift());
 let index=0,failure=null;const lane=async()=>{while(!failure&&index<order.length){const file=order[index++];try{await sendOne(file);}catch(e){failure=failure||e;}}};
 await Promise.all([lane(),lane()]);if(failure)throw failure;
 record.syncStatus='synced';record.syncError=null;record.syncFinishedAt=new Date().toISOString();record.googleReceipt={version:record.updatedAt,confirmedAt:new Date().toISOString(),folderId:folder.folderId,folderUrl:folder.folderUrl,files:progress.files};record.googleProgress=null;return saveSyncSnapshot(record);
}
async function syncGooglePending(onlyId=null){if(navigator.locks)return navigator.locks.request('campo-drive-sync',{ifAvailable:true},lock=>{if(!lock){driveFeedback('Sincronização em andamento em outra aba. Aguarde.');return;}return syncGooglePendingLocked(onlyId);});return syncGooglePendingLocked(onlyId);}
async function syncGooglePendingLocked(onlyId=null){
 if(driveBusy||syncBusy||typeof identificationBatchBusy!=='undefined'&&identificationBatchBusy||syncDestination!=='google')return;if(onlyId){const r=records.find(r=>r.id===onlyId);if(r&&typeof completionProblems==='function'&&completionProblems(r).length){driveFeedback(explainMissing(r),true);tell(explainMissing(r));[...$('recordlist').querySelectorAll('[data-edit]')].find(b=>b.dataset.edit===r.id)?.click();return;}}
 if(!navigator.onLine){driveFeedback('Sem internet. Registros continuam salvos e pendentes; serão enviados ao reconectar com o app aberto.');return;}
 if(!driveConnected){await checkDrive();if(!driveConnected)return;}
 driveBusy=true;$('syncDestination').disabled=true;renderSyncStatus();$('driveProgress').hidden=false;
 let sent=0,failures=0,firstFailure='',centralError='';
 try{
  const blocked=typeof completionProblems==='function'?records.filter(r=>!driveRecordInactive(r)&&completionProblems(r).length&&(!onlyId||r.id===onlyId)):[];const list=records.filter(r=>(!driveRecordInactive(r)&&(!receiptValid(r)||(driveConsolidation&&!consolidatedValid(r))))&&(!onlyId||r.id===onlyId)&&(typeof completionProblems!=='function'||!completionProblems(r).length)).map(r=>structuredClone(r));
  const uploadTotal=list.filter(r=>!receiptValid(r)).length,confirmed=new Set(list.filter(receiptValid).map(r=>r.id));
  // Confirm every inspection's files before processing the administrative spreadsheet.
  // Dois cadastros sobem ao mesmo tempo (cada um com seus arquivos em ordem): aproveita melhor a conexão sem sobrecarregar o receptor.
  const queue=list.filter(r=>!receiptValid(r)),active=new Map();let next=0,stopAll=false;
  const paint=()=>{const parts=[...active.values()].map(a=>a.total?`cadastro ${a.n}: ${a.label} ${a.done+(a.sending?1:0)} de ${a.total}`:`cadastro ${a.n}: preparando`);const frac=[...active.values()].reduce((s,a)=>s+(a.total?a.done/a.total:0),0);$('driveProgress').max=Math.max(1,uploadTotal);$('driveProgress').value=Math.min(uploadTotal,sent+failures+frac);driveFeedback(`${sent} de ${uploadTotal} cadastro(s) enviados`+(failures?` · ${failures} com falha`:'')+(parts.length?' · enviando '+parts.join(' · '):''));};
  async function one(summary,n){
   const record=await readLocalSnapshot(summary);
   if(!record){failures++;firstFailure=firstFailure||'Cadastro alterado antes do envio; a nova versão continua pendente.';return;}
   const slot={n,done:0,total:0,label:'arquivo',sending:false};active.set(n,slot);paint();
   try{
    const stored=await uploadDriveRecord(record,(done,total,name,starting)=>{slot.done=done;slot.total=total;slot.sending=Boolean(starting);slot.label=/_original\./.test(name||'')?'foto':/_georreferenciada/.test(name||'')?'foto com dados':'arquivo';paint();});
    if(stored){sent++;confirmed.add(record.id);Object.assign(summary,localRecordSummary(record));}else{failures++;firstFailure=firstFailure||'Cadastro editado durante o envio; a nova versão continua pendente.';}
   }catch(e){record.deletedRemote=e.code==='DELETED';record.syncStatus=record.deletedRemote?'deleted':'failed';record.syncError=e.name==='AbortError'?'Tempo de envio excedido. Tente novamente.':e.message;driveConnected=false;record.syncFinishedAt=new Date().toISOString();await saveSyncSnapshot(record);if(record.deletedRemote&&typeof applyRepositoryDeletions==='function')await applyRepositoryDeletions([record.id]);failures++;firstFailure=firstFailure||(e.name==='AbortError'?'Tempo de envio excedido. Tente novamente.':e.message);if(!navigator.onLine)stopAll=true;}
   finally{active.delete(n);paint();}
  }
  async function worker(){while(!stopAll&&next<queue.length){const index=next++;await one(queue[index],index+1);}}
  await Promise.all([worker(),worker()]);
  if(driveConsolidation){
   for(const record of list){
    if(!confirmed.has(record.id)||consolidatedValid(record))continue;
    try{
     const central=await driveAPI('consolidate',{recordId:record.id,version:record.updatedAt});
     if(central.consolidated!==true||central.version!==record.updatedAt)throw Error('Confirmação do Excel não corresponde à versão enviada.');
     record.consolidatedReceipt={version:record.updatedAt,confirmedAt:new Date().toISOString(),url:central.url||null};
     await saveSyncSnapshot(record);
     if(central.url){$('consolidatedLink').href=central.url;$('consolidatedLink').hidden=false;}
    }catch(e){centralError=e.name==='AbortError'?'Tempo de atualização do Excel excedido.':e.message;break;}
   }
  }
  const left=list.filter(r=>confirmed.has(r.id)&&!consolidatedValid(r)).length;
  $('consolidatedFeedback').textContent=centralError?'Arquivos das inspeções confirmados. Excel único pendente: '+centralError+' Use Atualizar Excel para tentar novamente, sem reenviar as fotos.':driveConsolidation?(left?'Há versões locais mais recentes para consolidar.':'Excel único confirmado para os cadastros processados.'):'Receptor sem consolidação ativa.';
  $('consolidatedFeedback').classList.toggle('error',Boolean(centralError));
  if(blocked.length){driveFeedback(sent+' cadastro(s) confirmado(s); '+blocked.length+' bloqueado(s) por preenchimento. '+blocked.slice(0,3).map(r=>(r.pole||r.id)+': '+completionProblems(r).map(p=>p.label).join(', ')).join(' · ')+'. Abra em Editar para completar.',true);}else driveFeedback(failures?sent+' cadastro(s) enviado(s); '+failures+' não concluído(s). '+firstFailure+' Os dados continuam salvos neste aparelho.':sent?sent+' cadastro(s) sincronizado(s). Dados e fotos confirmados.':'Dados e fotos já estavam sincronizados.',Boolean(failures));
 }catch(e){driveFeedback('Não foi possível concluir: '+e.message+' Os dados permanecem neste aparelho.',true);}
 finally{driveBusy=false;$('syncDestination').disabled=false;$('driveProgress').hidden=true;records=await loadLocalRecordIndex();renderRecords();renderSyncStatus();}
}
$('driveNow').onclick=()=>syncGooglePending();
window.addEventListener('offline',()=>{driveConnectionEpoch++;driveConnected=false;for(const controller of activeDriveControllers)controller.abort();driveFeedback('Sem internet. Cadastros e fotos permanecem salvos; o envio aguarda reconexão.');$('driveState').textContent='Offline. Os dados continuam neste aparelho.';renderSyncStatus();});
window.addEventListener('online',()=>{driveConnectionEpoch++;driveConnected=false;renderSyncStatus();setTimeout(async()=>{await checkDrive();if(syncAutomatic&&syncDestination==='google'&&driveConnected)syncGooglePending();},3000);});
$('xlsxExport').onclick=()=>{if(!records.length){tell('Salve uma inspeção antes de exportar.');return;}download(CampoExports.xlsx(records),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','campo-inspecoes.xlsx');};
$('kmlExport').onclick=()=>{if(!records.length){tell('Salve uma inspeção antes de exportar.');return;}download(CampoExports.kml(records),'application/vnd.google-earth.kml+xml','campo-arvores.kml');};

$('consolidateNow').onclick=()=>syncGooglePending();
