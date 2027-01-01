'use strict';
// Data do cadastro, última poda e vezes podado na ficha da árvore. A poda é sempre a do ID do poste.
// Compartilhado por Campo e Gestão. Só leitura: preenche depois que a ficha abriu e nunca impede de abri-la.
(()=>{
 const DAY=86400000,CACHE='arbora.pole.pruning.v1',OFF='arbora.pole.pruning.off.v1',STORE='arbora-podas-v1',KEY='/arbora-podas.json',LIMIT=300;
 const LABELS={created:'Data do cadastro',last:'Última poda no poste',times:'Vezes podado no poste'};
 const postId=value=>{const digits=String(value??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'');return /^\d{1,20}$/.test(digits)?digits.replace(/^0+/,''):'';};
 const read=key=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
 const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
 const today=()=>new Date(Date.now()-5*3600000).toISOString().slice(0,10);
 function dateBR(value){
  const text=String(value??'').trim();if(!text)return '';
  let m=text.match(/^(\d{4})-(\d{2})-(\d{2})$/)||text.match(/^(\d{4})-(\d{2})-(\d{2})[T ]00:00(?::00(?:\.0+)?)?Z?$/);if(m)return m[3]+'/'+m[2]+'/'+m[1];
  m=text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);if(m)return m[1].padStart(2,'0')+'/'+m[2].padStart(2,'0')+'/'+m[3];
  if(!/^\d{4}-\d{2}-\d{2}/.test(text))return '';
  const date=new Date(text);return Number.isFinite(date.getTime())?date.toLocaleDateString('pt-BR',{timeZone:'America/Rio_Branco'}):'';
 }
 // Cada dia com OS de poda executada no poste vale uma vez; duas OS no mesmo dia não contam em dobro.
 function index(rows,limit=today()){
  const days=new Map();
  for(const row of rows||[]){
   if(row?.[5]!=='executada')continue;
   const post=postId(row[0]),day=String(row[7]||'').slice(0,10);
   if(!post||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>limit)continue;
   const found=days.get(post);if(found)found.add(day);else days.set(post,new Set([day]));
  }
  const out=new Map();
  for(const [post,set] of days){const list=[...set].sort();out.set(post,{last:list[list.length-1],times:list.length,days:list});}
  return out;
 }
 // Árvore do levantamento VERA: createdAt seria o dia da atualização em campo, não o do levantamento.
 // A exceção é a distância remedida em campo: aí vale a data da nova medição.
 const remedida=(base,record)=>!record.veraBase&&!record.baseline&&Boolean(record.createdAt)&&Boolean(globalThis.CampoAtualizacao?.remedida(base,record));
 function created(record){
  const vera=record.veraBase||record.baseline||String(record.id||'').startsWith('vera-');
  if(!vera)return dateBR(record.createdAt)||dateBR(record.sourceDate)||String(record.sourceYear||'');
  const base=typeof veraBaseRow==='function'?veraBaseRow(record.id):null;
  if(base&&remedida(base,record))return dateBR(record.createdAt);
  return dateBR(record.sourceDate||record.data)||String(record.ano||record.sourceYear||base?.ano||'');
 }
 // ---------- fontes ----------
 const account=()=>window.CampoAccount?.current?.()||null;
 const NONE={last:'',times:0};
 const valid=v=>v&&typeof v.last==='string'&&Number.isInteger(v.times)&&v.times>=0?v:null;
 let sourceIndex=null,sourceRef=null,adminIndex=null,adminOwner='',adminRequest=null,adminFailed=0;
 const surveys=new Map(),waiting=new Map();
 async function json(path){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{const response=await fetch(path,{cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);return await response.json();}
  finally{clearTimeout(timer);}
 }
 async function fromManagement(post){
  const bridge=window.GestaoVeraBridge;if(!bridge?.pruningHistory)return null;
  const data=bridge.pruning||await bridge.pruningHistory();if(!data?.rows)return null;
  if(sourceRef!==data){sourceRef=data;sourceIndex=index(data.rows);}
  return sourceIndex.get(post)||NONE;
 }
 function saved(post){const cache=read(CACHE),item=cache?.owner===(account()?.id||'')?cache.items?.[post]:null;return item?{last:item[0],times:item[1],at:item[2]}:null;}
 function save(post,value){
  const owner=account()?.id||'',old=read(CACHE),items=old?.owner===owner&&old.items||{};
  delete items[post];items[post]=[value.last,value.times,Date.now()];
  // Chaves numéricas não guardam ordem de chegada: descarta pela data.
  const keys=Object.keys(items);if(keys.length>LIMIT)for(const key of keys.sort((a,b)=>items[a][2]-items[b][2]).slice(0,keys.length-LIMIT))delete items[key];
  write(CACHE,{owner,items});
 }
 // Pontos da rota já guardados no aparelho. Com pendência ou várias linhas, o total não é seguro: só mostra o que é certo.
 function fromRoute(post){
  const point=(window.CampoPruningPoints?.points?.()||[]).find(p=>p.post===post);
  return point&&!point.pending&&point.lastDay?{last:String(point.lastDay).slice(0,10),times:point.orders===1?1:null}:null;
 }
 // Conta de administrador: uma base compacta por dia, guardada fora do localStorage.
 async function adminMap(){
  const owner=account()?.id||'';
  if(adminIndex&&adminOwner===owner)return adminIndex;
  if(adminRequest)return adminRequest;
  if(Date.now()-adminFailed<300000)return null;
  adminRequest=(async()=>{
   let stale=null;
   const store=typeof caches==='undefined'?null:await caches.open(STORE).catch(()=>null);
   try{const kept=await(await store?.match(KEY))?.json();if(kept?.owner===owner){stale=new Map(kept.items.map(([p,last,times])=>[p,{last,times}]));if(Date.now()-kept.at<DAY||!navigator.onLine)return stale;}}catch{}
   if(!navigator.onLine)return stale;
   try{
    const data=await json('/api/vera/progress?dataset=pruning');if(!Array.isArray(data.rows))throw Error('Histórico indisponível.');
    const map=index(data.rows);
    try{await store?.put(KEY,new Response(JSON.stringify({owner,at:Date.now(),items:[...map].map(([p,v])=>[p,v.last,v.times])}),{headers:{'Content-Type':'application/json'}}));}catch{}
    return map;
   }catch{adminFailed=Date.now();return stale;}
  })();
  try{const map=await adminRequest;if(map){adminIndex=map;adminOwner=owner;}return map;}finally{adminRequest=null;}
 }
 // Devolve {last,times}, null (sem consulta para esta conta) ou 'offline'.
 async function lookup(post){
  if(window.GestaoVeraBridge)return fromManagement(post);
  const kept=saved(post);if(kept&&Date.now()-kept.at<DAY)return kept;
  if(!navigator.onLine){const map=account()?.role==='admin'?await adminMap():null;return map?map.get(post)||NONE:kept||fromRoute(post)||'offline';}
  if(Date.now()-(read(OFF)||0)>DAY/2)try{
   const data=await json('/api/field/pruning-points?post='+encodeURIComponent(post));
   const value=valid(data.pole);
   if(value){save(post,value);return value;}
   write(OFF,Date.now());
  }catch{}
  if(account()?.role==='admin'){const map=await adminMap();if(map)return map.get(post)||NONE;}
  return kept||fromRoute(post);
 }
 function once(post){if(!waiting.has(post))waiting.set(post,lookup(post).finally(()=>waiting.delete(post)));return waiting.get(post);}
 async function survey(id){
  if(surveys.has(id))return surveys.get(id);
  if(!navigator.onLine)return null;
  const data=await json('/api/shared/history?id='+encodeURIComponent(id)+'&offset=0');
  const bases=(data.snapshots||[]).filter(s=>s.kind==='baseline'),value=(bases.find(s=>s.sourceId===id)||bases[0])?.record||null;
  if(surveys.size>200)surveys.clear();surveys.set(id,value);return value;
 }
 // ---------- ficha ----------
 function mount(record,root,field){
  try{
   if(!record||!root)return;
   const make=field||((label,value)=>{const box=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;box.append(dt,dd);return {box,value:dd};});
   const add=(label,value)=>{const item=make(label,value);root.append(item.box);return item;};
   const known=created(record),vera=String(record.id||'').startsWith('vera-')||record.veraBase||record.baseline;
   const date=add(LABELS.created,known||'Não informada');
   if(vera&&!/^\d{2}\//.test(known)&&record.id)void survey(String(record.id).startsWith('vera-')?record.id:'vera-'+record.id).then(base=>{const value=base&&(remedida(base,record)?dateBR(record.createdAt):dateBR(base.sourceDate));if(value)date.value.textContent=value;}).catch(()=>{});
   const post=postId(record.pole||record.poste),last=add(LABELS.last,post?'Consultando…':'Sem ID do poste'),times=add(LABELS.times,post?'Consultando…':'Sem ID do poste');
   if(!post)return;
   const paint=value=>{
    if(value==='offline'){last.value.textContent=times.value.textContent='Sem internet para consultar';return;}
    if(!value&&window.GestaoVeraBridge){last.value.textContent=times.value.textContent='Indisponível agora';return;}
    if(!value){last.box.remove();times.box.remove();return;}
    last.value.textContent=value.times===0?'Sem poda registrada':dateBR(value.last)||'—';
    if(value.times===null)times.box.remove();
    else{times.value.textContent=String(value.times);if(value.days?.length>1)times.box.title=value.days.map(dateBR).join(' · ');}
   };
   void once(post).then(paint,()=>paint(null));
  }catch(error){console.warn('Histórico de poda do poste indisponível.',error);}
 }
 // Mesma leitura do Campo na gestão: o principal à vista e o resto em "Mais detalhes". Nenhum campo é retirado.
 function compact(root,keep){
  const grid=root?.querySelector('.detail-grid');if(!grid)return grid;
  const more=document.createElement('details'),title=document.createElement('summary'),rest=document.createElement('div');
  title.textContent='Mais detalhes';rest.className='detail-grid';more.className='record-more';more.append(title,rest);
  for(const box of [...grid.children])if(!keep.includes(box.querySelector('span')?.textContent))rest.append(box);
  if(rest.children.length)grid.after(more);
  return grid;
 }
 const api={compact,mount,index,postId,dateBR,created};
 if(typeof window!=='undefined')window.CampoPolePruning=api;
 if(typeof module!=='undefined')module.exports=api;
})();
