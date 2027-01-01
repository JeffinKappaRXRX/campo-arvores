'use strict';
// T4 = baixa tensão: poste que só tem BT. Se passa MT no poste, quem manda é a MT (T1, T2 ou T3, pelo vão da MT).
// Quem está sem trecho (chave antiga ou em branco) recebe o trecho do vão da MT do próprio poste; no encontro de trechos vale o maior (T1, depois T2).
// A conferência usa a rede MT que o planejador de rotas já guarda no navegador e roda fora da tela, uma vez por poste.
(root=>{
 const ROTULO='T4 (só BT)',key=(post,vao)=>post+'|'+vao;
 const decididos=new Map(),vaos=new Map(),trechos=new Map();let versao=0,timer=0,worker=null,esperando=false,falhas=0;
 const id=v=>String(v??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'').replace(/^0+(?=\d)/,'');
 const ehT4=(post,vao='')=>decididos.get(key(id(post),id(vao)))===true;
 const trechoDe=(post,vao)=>trechos.get(key(id(post),id(vao)))||'';
 // Vão novo que ainda não está no cadastro de trechos: vale o do vizinho mais perto no mesmo alimentador (até 300 m).
 function vizinho(lista,a,k,secao,alim){
  if(!trechos.size||!decididos.has(k)||!a.lat||!a.lon)return '';
  const kx=111320*Math.cos(a.lat*Math.PI/180);let melhor=300,s='';
  for(const b of lista){const t=b!==a&&(!alim(a)||alim(b)===alim(a))?secao(b):'';if(!/^[123]$/.test(t))continue;const d=Math.hypot((b.lon-a.lon)*kx,(b.lat-a.lat)*110574);if(d<melhor){melhor=d;s=t;}}
  return s;
 }
 // Trecho de cada vão pelo cadastro da rede que o painel já carregou.
 function ligaTrechos(){
  const park=root.GestaoVeraBridge?.park;if(!park?.ids||!vaos.size)return false;
  const quer=new Set([...vaos.values()].flat()),secao=new Map();
  for(let i=0;i<park.ids.length;i++){const v=String(park.ids[i]);if(quer.has(v))secao.set(v,String(park.totals[park.groupIds[i]]?.section??''));}
  let mudou=false;
  for(const [k,lista] of vaos){const s=lista.map(v=>secao.get(v)).filter(x=>/^[123]$/.test(x||'')).sort()[0];if(s&&trechos.get(k)!==s){trechos.set(k,s);mudou=true;}}
  return mudou;
 }
 // Pontos de poda: T1 e T2 são os pactuados e ficam como estão; muda só o que era T3 ou estava sem trecho.
 // pacto: nas telas de meta, o poste que só agora foi ligado ao T1/T2 segue sem trecho, para não mudar o combinado.
 function pontos(lista,{pacto=false}={}){
  for(const p of lista)if((p.section==='3'||p.section==='')&&p.post&&ehT4(p.post)){p.sectionBase=p.section;p.section='4';}
  for(const p of lista)if(p.section===''){const s=trechoDe(p.post,'')||vizinho(lista,p,key(id(p.post),''),x=>x.sectionBase===undefined?x.section:'',x=>x.feeder);if(s){p.sectionBase='';p.novoT12=s==='1'||s==='2';if(!pacto||!p.novoT12)p.section=s;}}
  return lista;
 }
 function arvores(lista){
  for(const t of lista)if((id(t.poste)||id(t.vao))&&ehT4(t.poste,t.vao)){if(t.trecho!=='T4')t.trechoBase=t.trecho||'';t.trecho='T4';}
  for(const t of lista)if(!t.trecho){const s=trechoDe(t.poste,t.vao)||vizinho(lista,t,key(id(t.poste),id(t.vao)),x=>x.trechoBase===undefined?String(x.trecho||'').slice(1):'',x=>x.alimentador);if(s){t.trechoBase='';t.trecho='T'+s;}}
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
  const itens=pendentes();if(!itens.length){if(vaos.size&&!trechos.size&&ligaTrechos()){versao++;root.dispatchEvent(new Event('campo-t4'));}return;}
  esperando=true;worker=new Worker('route-network-worker.js'+new URL(src,location.href).search);
  const fim=()=>{worker?.terminate();worker=null;esperando=false;};
  worker.onerror=()=>{falhas++;fim();};
  worker.onmessage=({data:r})=>{
   fim();if(r.error||!Array.isArray(r.data?.t4)){falhas++;return;}
   const t4=new Set(r.data.t4);for(const i of itens)decididos.set(i[0],t4.has(i[0]));
   for(const [k,l] of r.data.vaos)vaos.set(k,l);
   if(ligaTrechos()||t4.size){versao++;root.dispatchEvent(new Event('campo-t4'));}
  };
  worker.postMessage({id:1,action:'t4',itens,adminSession:sessionStorage.getItem('campo-admin-session')||''});
 }
 const src=root.document?.currentScript?.src||'trecho-t4.js';
 const agenda=()=>{clearTimeout(timer);timer=setTimeout(confere,4000);};
 const api={ROTULO,pontos,arvores,ehT4,get versao(){return versao;},decide(lista){for(const [post,vao=''] of lista)decididos.set(key(id(post),id(vao)),true);versao++;},
  liga(lista){for(const [post,vao,ids] of lista){const k=key(id(post),id(vao));vaos.set(k,ids);if(!decididos.has(k))decididos.set(k,false);}return ligaTrechos();}};
 root.CampoT4=api;if(typeof module!=='undefined')module.exports=api;
 if(root.addEventListener&&root.document){
  for(const ev of ['gestao-vera-data','campo-unified-data'])root.addEventListener(ev,agenda);
  root.addEventListener('campo-control-logout',()=>{clearTimeout(timer);worker?.terminate();worker=null;esperando=false;decididos.clear();vaos.clear();trechos.clear();falhas=0;versao++;});
 }
})(typeof globalThis!=='undefined'?globalThis:self);
