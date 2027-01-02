'use strict';
// Árvore cadastrada pelo Street View: mostra a imagem original do Google, ao vivo, já apontada para a árvore.
// Nada é copiado: usa o mesmo quadro que o Google Maps oferece em "Compartilhar > Incorporar um mapa".
(root=>{
 const num=(v,a,b)=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=a&&Number(v)<=b?Number(v):null;
 function camera(record){
  const o=record?.origin?.source==='street_view'?record.origin:record?.measurements?.streetView;if(!o||o.source!=='street_view'||!/^[\w-]{20,70}$/.test(o.panoId||''))return null;
  const lat=num(o.panoLat,-90,90),lon=num(o.panoLon,-180,180),heading=num(o.heading,0,360),pitch=num(o.pitch,-90,90),fov=num(o.fov,15,100);
  return [lat,lon,heading,pitch,fov].includes(null)?null:{pano:o.panoId,lat,lon,heading,pitch,fov};
 }
 // O quadro do Google pede fator de zoom, não ângulo: fov = 3,9018z² - 42,432z + 123.
 const fator=fov=>Math.max(.4,Math.min(5,(42.432-Math.sqrt(42.432**2-4*3.9018*(123-fov)))/7.8036)).toFixed(4);
 const quadro=(c,fov=c.fov,pitch=c.pitch)=>'https://www.google.com/maps/embed?pb=!4v1!6m8!1m7!1s'+c.pano+'!2m2!1d'+c.lat+'!2d'+c.lon+'!3f'+c.heading+'!4f'+pitch+'!5f'+fator(fov);
 const google=(c,fov=c.fov)=>{const u=new URL('https://www.google.com/maps/@');for(const [k,v] of Object.entries({api:1,map_action:'pano',pano:c.pano,heading:c.heading,pitch:c.pitch,fov:Math.max(20,fov)}))u.searchParams.set(k,v);return u.href;};
 // As quatro vistas da mesma imagem original: da rua inteira até as folhas.
 const vistas=c=>[['Panorâmica',Math.min(100,Math.max(75,c.fov*1.6))],['Árvore',c.fov],['Copa (zoom)',Math.max(15,c.fov/2.6)],['Folhas (zoom máximo)',Math.max(9,c.fov/5)]];
 function painel(c,doc=document,inicio=1){
  const box=doc.createElement('div');box.className='rua-arvore';
  const frame=doc.createElement('iframe');frame.title='Street View apontado para a árvore';frame.allowFullscreen=true;frame.referrerPolicy='no-referrer-when-downgrade';frame.loading='lazy';
  const bar=doc.createElement('div'),buttons=[];bar.className='rua-arvore-barra';
  for(const [text,fov] of vistas(c)){
   const b=doc.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>{frame.src=quadro(c,fov);for(const x of buttons)x.setAttribute('aria-pressed',String(x===b));};buttons.push(b);bar.append(b);
  }
  const link=doc.createElement('a');link.href=google(c);link.target='_blank';link.rel='noopener noreferrer';link.className='button-link';link.textContent='Abrir no Google ↗';bar.append(link);
  box.append(frame,bar);buttons[inicio].onclick();return box;
 }
 // Panorâmica e zoom lado a lado na ficha. O toque em cada uma abre grande.
 function fotos(c,abre,doc=document,quais=[0,2],nome=''){
  const box=doc.createElement('div');box.className='rua-fotos';const todas=vistas(c);
  for(const i of quais){
   const [text,fov]=todas[i],tile=doc.createElement('div'),frame=doc.createElement('iframe'),b=doc.createElement('button');tile.className='rua-foto';
   frame.title='Street View: '+text;frame.tabIndex=-1;frame.referrerPolicy='no-referrer-when-downgrade';frame.src=quadro(c,fov);
   b.type='button';b.textContent=text+' · ampliar';b.setAttribute('aria-label','Ampliar: '+text);b.onclick=()=>abre(i);tile.append(frame);
   // A câmera foi salva apontada para a árvore: o centro do quadro é ela.
   if(i===0){const alvo=doc.createElement('span');alvo.className='rua-alvo';alvo.textContent=nome||'Esta árvore';tile.append(alvo);}
   tile.append(b);box.append(tile);
  }
  return box;
 }
 const api={camera,quadro,google,vistas,painel,fotos};
 root.CampoRuaArvore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:self);
