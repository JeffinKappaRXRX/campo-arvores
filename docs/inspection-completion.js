'use strict';let identificationBatchBusy=false;
function completionProblems(r){
 const photos=r.photos?.map(p=>p.hasLocalOriginal?{...p,original:'local'}:p);
 return CampoInspectionRules.savedMissing({...r,photos});
}
function automaticIdentificationFlag(r){if(!CampoInspectionRules.unknownSpecies(r)||!r.photos?.length||r.plantIdentification?.results?.length)return r;if(!r.photos.some(p=>p.identify)&&r.grouped!=='sim')r.photos.slice(0,5).forEach(p=>p.identify=true);const selected=r.photos.filter(p=>p.identify).slice(0,5);r.plantIdentification={provider:'Pl@ntNet',status:'queued',queuedAt:r.plantIdentification?.queuedAt||new Date().toISOString(),photoIds:selected.map(p=>p.id),automatic:true};return r;}
function completionRecordVisible(r){const filter=$('completionFilter')?.value||'';return filter==='incomplete'?completionProblems(r).length>0:filter==='identification'?CampoInspectionRules.identificationPending(r):filter==='suggested'?plantSuggestionsToReview(r):true;}
function explainMissing(r){return 'Preencha antes de sincronizar: '+completionProblems(r).map(p=>p.label).join(', ')+'. O cadastro permanece salvo no aparelho.';}
function renderCompletion(){if(!$('formCompletion'))return;renderSyncIdentification();const current=read(),missing=CampoInspectionRules.formMissing(current).filter(problem=>editing||problem.field!=='photos');$('formCompletion').hidden=!missing.length;$('formCompletion').textContent=missing.length?'Para concluir o cadastro, preencha: '+missing.map(p=>p.label).join(', ')+'. Você pode guardar como rascunho.':'';for(const article of $('recordlist').querySelectorAll('.record')){const id=article.querySelector('[data-edit]')?.dataset.edit,r=records.find(r=>r.id===id);if(!r)continue;article.querySelector('.completion-status')?.remove();const problems=completionProblems(r),waiting=CampoInspectionRules.identificationPending(r);if(!problems.length&&!waiting)continue;const e=document.createElement('div');e.className='completion-status';if(problems.length){const p=document.createElement('p');p.textContent='Pendente de preenchimento: '+problems.map(p=>p.label).join(', ')+(receiptValid(r)?'. Arquivos de uma versão anterior já foram confirmados no Drive.':'. Sincronização bloqueada.');e.append(p);}if(waiting){const p=document.createElement('p');p.textContent=r.plantIdentification?.results?.length?'Identificação recebida · abrir e confirmar espécie.':r.photos?.length?'Espécie pendente · identificar quando houver internet.':'Espécie pendente · adicione fotos.';e.append(p);}article.append(e);}}
const hasPlantOriginal=photo=>photo?.hasLocalOriginal===true||typeof photo?.original==='string'&&Boolean(photo.original.trim());
function inactivePlantRecord(record){
 return record.deletedRemote||typeof sharedTrees!=='undefined'&&sharedTrees.get(record.id)?.sharedDeleted;
}
function batchPlantPhotos(record,hasOriginal=hasPlantOriginal){
 const local=(record.photos||[]).filter(hasOriginal);
 const queued=new Set(record.plantIdentification?.photoIds||[]);
 const requested=local.filter(photo=>queued.has(photo.id));
 const marked=local.filter(photo=>photo.identify);
 return (requested.length?requested:marked.length?marked:record.grouped==='sim'?[]:local).slice(0,5);
}
function eligibleIdentificationRecord(record){
 return !inactivePlantRecord(record)&&CampoInspectionRules.unknownSpecies(record)&&
  !record.plantIdentification?.results?.length&&batchPlantPhotos(record).length>0;
}
function plantSuggestionsToReview(record){
 return !inactivePlantRecord(record)&&record.plantIdentification?.status==='suggested'&&record.plantIdentification.results?.length>0;
}
function batchIdentificationStatus(message){
 for(const id of ['batchIdentificationStatus','syncIdentificationStatus'])$(id).textContent=message;
}
function renderSyncIdentification(){
 const pending=records.filter(eligibleIdentificationRecord);
 const review=records.filter(plantSuggestionsToReview).length;
 const available=pending.some(record=>record.id!==editing);
 $('syncIdentificationCount').textContent=pending.length+' aguardando análise · '+review+' para revisar';
 $('identifyBatchSync').disabled=!navigator.onLine||identificationBatchBusy||!available;
 $('reviewBatchSync').disabled=!review||identificationBatchBusy;
 $('identifyBatchAll').disabled=$('identifyBatchSelected').disabled=identificationBatchBusy;
 if(!identificationBatchBusy){
  $('syncIdentificationConnection').textContent=!navigator.onLine?
   'Sem internet. Salve as inspeções com fotos e marque a espécie como “Não identificada”. Identifique em lote quando reconectar.':
   pending.length&&!available?'Feche a edição aberta para incluir essa árvore na análise.':
   'Cadastros com espécie “Não identificada” e fotos neste aparelho entram na fila. Revise as sugestões antes de confirmar a espécie.';
 }
}
async function saveBatchIdentification(id,version,identification){
 return req('records','readwrite',store=>store.get(id),request=>{
  const record=request.result;
  if(editing===id||!record||record.updatedAt!==version||!eligibleIdentificationRecord(record))return false;
  const now=new Date().toISOString();
  const updatedAt=now===version?new Date(Date.parse(now)+1).toISOString():now;
  const next={...record,plantIdentification:identification,updatedAt,syncStatus:'pending',syncError:null,sharedOperationId:null};
  for(const key of ['googleReceipt','googleProgress','consolidatedReceipt','syncReceipt','syncProgress'])delete next[key];
  request.source.put(next);
  return localRecordSummary(next);
 });
}
function temporaryIdentificationFailure(error){
 return !navigator.onLine||['AbortError','TypeError'].includes(error.name)||
  [401,403,429].includes(error.status)||error.status>=500;
}
async function identifyPendingBatch(onlySelected=false){
 if(plantBusy||identificationBatchBusy||driveBusy||syncBusy||
  typeof sharedBusy!=='undefined'&&sharedBusy||typeof selectionSyncBusy!=='undefined'&&selectionSyncBusy){
  batchIdentificationStatus('Aguarde o envio ou a identificação em andamento e tente novamente.');
  return;
 }
 if(!navigator.onLine){
  batchIdentificationStatus('Sem internet. A fila e as fotos continuam salvas neste aparelho.');
  return;
 }
 const list=records.filter(record=>eligibleIdentificationRecord(record)&&record.id!==editing&&
  (!onlySelected||selectedRecords.has(record.id)));
 if(!list.length){
  batchIdentificationStatus(onlySelected?
   'Selecione cadastros com espécie pendente e fotos salvas neste aparelho.':
   'Nenhum cadastro disponível para análise. Se houver uma edição aberta, feche-a e tente novamente.');
  return;
 }
 if(!confirm('Analisar '+list.length+' cadastro(s), enviando até 5 fotos separadamente por árvore ao Pl@ntNet? Você poderá revisar as sugestões antes de confirmar.'))return;
 identificationBatchBusy=true;
 plantBusy=true;
 renderSyncIdentification();
 renderSyncStatus();
 let saved=0,failed=0,skipped=0,checked=0,lastFailure='',pause='';
 try{
  for(const summary of list){
   if(!navigator.onLine){pause='A conexão foi interrompida.';break;}
   const record=await readLocalSnapshot(summary);
   const selected=record?batchPlantPhotos(record,photo=>typeof photo.original==='string'&&Boolean(photo.original.trim())):[];
   if(!record||editing===record.id||!eligibleIdentificationRecord(record)||!selected.length){checked++;skipped++;continue;}
   batchIdentificationStatus('Analisando '+(checked+1)+' de '+list.length+' · '+(record.pole||record.id)+'…');
   let identification;
   try{identification=await requestPlantIdentification(selected);}
   catch(error){
    const detail=error.name==='AbortError'?'Tempo de resposta excedido.':error.message;
    if(temporaryIdentificationFailure(error)){pause=!navigator.onLine?'A conexão foi interrompida.':detail;break;}
    checked++;failed++;lastFailure=detail;continue;
   }
   const stored=await saveBatchIdentification(record.id,record.updatedAt,identification);
   if(stored){
    const index=records.findIndex(item=>item.id===record.id&&item.updatedAt===record.updatedAt);
    if(index>=0)records[index]=stored;
    saved++;
   }else skipped++;
   checked++;
  }
 }catch(error){pause='A análise parou: '+error.message;}
 finally{
  identificationBatchBusy=false;
  plantBusy=false;
  renderRecords();
 }
 const parts=[saved+' com sugestões para revisar'];
 if(failed)parts.push(failed+' sem resultado');
 if(skipped)parts.push(skipped+' com fotos indisponíveis ou registro em edição');
 if(pause)parts.push((list.length-checked)+' aguardando retomada');
 batchIdentificationStatus(parts.join(' · ')+'. '+(pause||lastFailure||
  (saved?'Abra Revisar sugestões para confirmar as espécies.':'')));
}
async function initCompletion(){renderRecords();renderCompletion();}
const filters=document.createElement('article');filters.className='completion-tools';filters.innerHTML='<label>Filtrar mapeamentos<select id="completionFilter"><option value="">Todos os cadastros</option><option value="incomplete">Pendentes de preenchimento</option><option value="identification">Árvores a identificar / revisar</option><option value="suggested">Sugestões para confirmar</option></select></label><div class="maptoolbar"><button type="button" id="identifyBatchAll" class="secondary">Identificar todas as pendentes</button><button type="button" id="identifyBatchSelected" class="secondary">Identificar selecionadas</button></div><p id="batchIdentificationStatus" role="status" class="hint">Analisa as fotos de cada cadastro deste aparelho. As sugestões são confirmadas em Editar.</p>';$('search').before(filters);$('completionFilter').onchange=renderRecords;$('identifyBatchAll').onclick=()=>identifyPendingBatch(false);$('identifyBatchSelected').onclick=()=>identifyPendingBatch(true);$('processPlantQueue').onclick=()=>identifyPendingBatch(false);$('processPlantQueue').textContent='Identificar cadastros pendentes';
$('identifyBatchSync').onclick=()=>void identifyPendingBatch();
$('reviewBatchSync').onclick=()=>{
 $('completionFilter').value='suggested';
 recordsPage=0;
 view('records');
 if(!$('records').hidden)$('completionFilter').focus();
};
for(const event of ['online','offline'])window.addEventListener(event,renderSyncIdentification);
const formNotice=document.createElement('p');formNotice.id='formCompletion';formNotice.className='completion-status';formNotice.setAttribute('role','status');formNotice.hidden=true;$('form').querySelector('.sectionhead').after(formNotice);$('form').addEventListener('input',renderCompletion);$('form').addEventListener('change',renderCompletion);
