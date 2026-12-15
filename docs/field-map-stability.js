(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else{root.CampoMapStability=api;try{root.CampoMapGuard=api.guard(root.localStorage);}catch{root.CampoMapGuard=api.guard(null);}}
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const MOBILE=/Android|webOS|iPhone|iPad|iPod|IEMobile|Opera Mini/i;
 function lowResource(navigatorLike={}){
  const mobile=Boolean(navigatorLike.userAgentData?.mobile)||MOBILE.test(String(navigatorLike.userAgent||''));
  const memory=Number(navigatorLike.deviceMemory),cores=Number(navigatorLike.hardwareConcurrency);
  return mobile||(Number.isFinite(memory)&&memory>0&&memory<=4)||(Number.isFinite(cores)&&cores>0&&cores<=4);
 }
 function choose({manual=null,query='',interrupted=false,navigatorLike={}}={}){
  if(interrupted||lowResource(navigatorLike))return true;
  if(manual!==null)return manual==='1';
  return new URLSearchParams(query).get('mapa')==='leve';
 }
 // Guarda do mapa: anota a etapa que está desenhando. Se a aba morrer no meio (falta de memória no celular),
 // a próxima abertura sabe qual etapa foi e abre essa camada em versão reduzida por 24 h, em vez de morrer de novo.
 const NOMES={rota:'a rota de vistoria',pinos:'as árvores salvas',rede:'a rede elétrica',fundo:'o mapa de fundo'};
 function guard(storage,clock=()=>Date.now()){
  const KEY='arbora.field.map.stage',SKIP='arbora.field.map.reduced';
  const get=k=>{try{return storage?storage.getItem(k):null;}catch{return null;}};
  const put=(k,v)=>{try{if(!storage)return;if(v===null)storage.removeItem(k);else storage.setItem(k,v);}catch{}};
  let previous=[];try{previous=(JSON.parse(get(KEY)||'null')||{}).stages||[];}catch{}
  let reduced={};try{reduced=JSON.parse(get(SKIP)||'{}')||{};}catch{}
  const now=clock();
  for(const k of Object.keys(reduced))if(!(now-reduced[k]<86400000))delete reduced[k];
  for(const s of previous)reduced[s]=now;
  put(SKIP,Object.keys(reduced).length?JSON.stringify(reduced):null);
  put(KEY,null);
  const active=new Map();
  const save=()=>put(KEY,active.size?JSON.stringify({stages:[...active.keys()],at:new Date(clock()).toISOString()}):null);
  return {
   previous,
   reduced:stage=>Object.hasOwn(reduced,stage),
   reducedList:()=>Object.keys(reduced),
   names:list=>list.map(s=>NOMES[s]||s).join(', '),
   begin(stage){active.set(stage,(active.get(stage)||0)+1);save();},
   end(stage,delay=3000){const done=()=>{const n=(active.get(stage)||1)-1;if(n<=0)active.delete(stage);else active.set(stage,n);save();};if(delay>0)setTimeout(done,delay);else done();},
   mark(stage){reduced[stage]=clock();put(SKIP,JSON.stringify(reduced));},
   restore(){reduced={};put(SKIP,null);}
  };
 }
 return {lowResource,choose,guard};
});
