'use strict';
// Regra da atualização: mudou a distância da copa à rede = nova medição (data de hoje e fotos novas).
// Reposicionar, corrigir ou completar o que estava vazio = mesmo cadastro (data e fotos antigas continuam).
(root=>{
 const REDES=['mt','bt','at'],FOTOS=3;
 const tem=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0;
 const sim=v=>v===true||v==='sim';
 const medida=(r,k)=>sim(r?.[k])&&tem(r[k+'Distance'])?Number(r[k+'Distance']):null;
 // Distância que não existia e foi preenchida é complemento; só conta a que tinha valor e mudou (1 cm de folga do arredondamento).
 function remedida(antes,depois){
  if(!antes||!depois)return false;
  return REDES.some(k=>{const a=medida(antes,k);if(a===null||depois[k]===undefined)return false;const d=medida(depois,k);return d===null||Math.abs(a-d)>.0101;});
 }
 const doLevantamento=t=>t&&Object.fromEntries(REDES.flatMap(k=>{const v=t['dist'+k.toUpperCase()];return [[k,tem(v)],[k+'Distance',tem(v)?v:'']];}));
 const rua=r=>r?.origin?.source==='street_view'?r.origin:r?.measurements?.streetView?.source==='street_view'?r.measurements.streetView:null;
 const base=r=>({...Object.fromEntries(REDES.flatMap(k=>[[k,sim(r[k])],[k+'Distance',r[k+'Distance']??'']])),fotos:(r.photos||[]).map(p=>p.id),rua:rua(r)});
 const novas=(antes,fotos)=>{const ids=new Set(antes?.fotos||[]);return (fotos||[]).filter(p=>!ids.has(p.id));};
 // Foto nova na frente; as antigas ficam atrás até o limite de 12, e todas permanecem no histórico.
 function ordenar(antes,fotos,limite=12){const n=novas(antes,fotos),ids=new Set(n.map(p=>p.id));return [...n,...fotos.filter(p=>!ids.has(p.id))].slice(0,Math.max(limite,n.length));}
 const api={FOTOS,remedida,doLevantamento,base,novas,ordenar,rua};
 root.CampoAtualizacao=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:self);
