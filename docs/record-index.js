'use strict';

// The record index carries photo metadata. Originals and stamped images stay in IndexedDB.
function localRecordSummary(record){
 return {...record,photos:(record.photos||[]).map(({original,annotated,hasLocalOriginal,hasLocalAnnotation,...metadata})=>({
  ...metadata,hasLocalOriginal:hasLocalOriginal===true||typeof original==='string'&&Boolean(original.trim()),hasLocalAnnotation:hasLocalAnnotation===true||Boolean(annotated)
 }))};
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 const open=indexedDB.open('campo-vegetacao',1);
 open.onerror=()=>postMessage({error:open.error?.message||'Não foi possível ler os cadastros locais.'});
 open.onupgradeneeded=()=>open.transaction.abort();
 open.onsuccess=()=>{
  const connection=open.result,transaction=connection.transaction('records','readonly');
  let batch=[];
  const cursor=transaction.objectStore('records').openCursor();
  cursor.onsuccess=()=>{
   const entry=cursor.result;
   if(!entry)return;
   batch.push(localRecordSummary(entry.value));
   if(batch.length===100){postMessage({batch});batch=[];}
   entry.continue();
  };
  transaction.oncomplete=()=>{connection.close();postMessage({batch,done:true});};
  transaction.onabort=()=>{connection.close();postMessage({error:transaction.error?.message||'Leitura dos cadastros interrompida.'});};
 };
}
