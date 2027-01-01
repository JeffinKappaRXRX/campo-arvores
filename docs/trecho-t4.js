'use strict';
// T4 = baixa tensão: poste que só tem BT. Se passa MT no poste, quem manda é a MT (T1, T2 ou T3, pelo vão da MT).
// A conferência usa a rede MT que o planejador de rotas já guarda no navegador e roda fora da tela, uma vez por poste.
(root=>{
 const ROTULO='T4 (só BT)',key=(post,vao)=>post+'|'+vao;
 const decididos=new Map();let versao=0,timer=0,worker=null,esperando=false,falhas=0;
 const id=v=>String(v??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'').replace(/^0+(?=\d)/,'');
 const ehT4=(post,vao='')=>decididos.get(key(id(post),id(vao)))===true;
 // Pontos de poda: T1 e T2 são os pactuados e ficam como estão; muda só o que era T3 ou estava sem trecho.
 function pontos(lista){
  for(const p of lista)if((p.section==='3'||p.section==='')&&p.post&&ehT4(p.post)){p.sectionBase=p.section;p.section='4';}
  return lista;
 }
 function arvores(lista){
  for(const t of lista)if((id(t.poste)||id(t.vao))&&ehT4(t.poste,t.vao)){if(t.trecho!=='T4')t.trechoBase=t.trecho||'';t.trecho='T4';}
  return lista;
 }
 function pendentes(){
  const out=new Map(),junta=(post,vao,lat,lon)=>{
   post=id(post);vao=id(vao);if(!post&&!vao||!Number.isFinite(lat)||!Number.isFinite(lon))return;
   const k=key(post,vao);if(!decididos.has(k)&&!out.has(k))out.set(k,[k,post,vao,lat,lon]);
  };
  for(const r of root.GestaoVeraBridge?.pruning?.rows||[])junta(r[0],'',r[8],r[9]);
  for(const t of root.CampoParque?.unifiedSnapshot?.()?.trees||[])junta(t.poste,t.vao,Number(t.lat),Number(t.lon));
  return [...out.values()];
 }
 function confere(){
  if(esperando||falhas>2||!root.CampoControl?.authorized?.())return;
  const itens=pendentes();if(!itens.length)return;
  esperando=true;worker=new Worker('route-network-worker.js'+new URL(src,location.href).search);
  const fim=()=>{worker?.terminate();worker=null;esperando=false;};
  worker.onerror=()=>{falhas++;fim();};
  worker.onmessage=({data:r})=>{
   fim();if(r.error||!Array.isArray(r.data)){falhas++;return;}
   const t4=new Set(r.data);for(const i of itens)decididos.set(i[0],t4.has(i[0]));
   if(t4.size){versao++;root.dispatchEvent(new Event('campo-t4'));}
  };
  worker.postMessage({id:1,action:'t4',itens,adminSession:sessionStorage.getItem('campo-admin-session')||''});
 }
 const src=root.document?.currentScript?.src||'trecho-t4.js';
 const agenda=()=>{clearTimeout(timer);timer=setTimeout(confere,4000);};
 const api={ROTULO,pontos,arvores,ehT4,get versao(){return versao;},decide(lista){for(const [post,vao=''] of lista)decididos.set(key(id(post),id(vao)),true);versao++;}};
 root.CampoT4=api;if(typeof module!=='undefined')module.exports=api;
 if(root.addEventListener&&root.document){
  for(const ev of ['gestao-vera-data','campo-unified-data'])root.addEventListener(ev,agenda);
  root.addEventListener('campo-control-logout',()=>{clearTimeout(timer);worker?.terminate();worker=null;esperando=false;decididos.clear();falhas=0;versao++;});
 }
})(typeof globalThis!=='undefined'?globalThis:self);
