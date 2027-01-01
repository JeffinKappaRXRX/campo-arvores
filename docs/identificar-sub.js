'use strict';
// Subtelas da identificação: enquadrar a imagem para o Pl@ntNet e reposicionar o ponto na árvore certa.
// A imagem enquadrada só vai para a análise e some ao fechar: nada é guardado.
(root=>{
 const rad=Math.PI/180;
 const metros=(a,b)=>Math.hypot((b.lat-a.lat)*111320,(b.lon-a.lon)*111320*Math.cos(a.lat*rad));
 const rumo=(a,b)=>(Math.atan2((b.lon-a.lon)*Math.cos(a.lat*rad),b.lat-a.lat)/rad+360)%360;
 const limite=(v,a,b)=>Math.max(a,Math.min(b,v)),um=v=>Math.round(v*10)/10;
 // Aponta a câmera para o ponto novo, com abertura que mostra a árvore inteira e a rede.
 function mira(c,p,altura){
  const d=Math.max(4,metros(c,p)),h=limite(Number(altura)||8,3,30);
  return {heading:um(rumo(c,p)),pitch:um(limite(Math.atan((h*.55-2.5)/d)/rad,2,25)),fov:um(limite(2*Math.atan(h*.8/d)/rad,30,75))};
 }
 function reposiciona(r,p,cam,medidas={}){
  r.lat=Number(p.lat.toFixed(6));r.lon=Number(p.lon.toFixed(6));
  if(cam){if(r.origin?.source==='street_view')r.origin={...r.origin,...cam};else if(r.measurements?.streetView)r.measurements={...r.measurements,streetView:{...r.measurements.streetView,...cam}};}
  for(const [k,v] of Object.entries(medidas))r[k]=v;
  return r;
 }
 const numero=v=>{const s=String(v??'').trim().replace(',','.');return /^\d+(\.\d+)?$/.test(s)?s:null;};
 // Retângulo arrastado (na tela) para pixels da imagem.
 function recorte(a,b,tela,img){const k=img.width/tela.width,x=Math.max(0,Math.min(a.x,b.x))*k,y=Math.max(0,Math.min(a.y,b.y))*k;return {x:Math.round(x),y:Math.round(y),w:Math.round(Math.min(img.width-x,Math.abs(a.x-b.x)*k)),h:Math.round(Math.min(img.height-y,Math.abs(a.y-b.y)*k))};}
 const perto=(rows,p,m=120)=>{const dy=m/111320*1e6,dx=dy/Math.cos(p.lat*rad),X=p.lon*1e6,Y=p.lat*1e6;return rows.filter(l=>{const xy=l[10];for(let i=0;i<xy.length;i+=2)if(Math.abs(xy[i]-X)<dx&&Math.abs(xy[i+1]-Y)<dy)return true;return false;});};
 const api={metros,rumo,mira,reposiciona,numero,recorte,perto};
 root.CampoIdentificarSub=api;if(typeof module!=='undefined')module.exports=api;
 if(typeof document==='undefined')return;

 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const botao=(text,fn,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
 function janela(titulo,ajuda){
  const d=el('dialog','','id-sub'),topo=el('div','','id-sub-topo');topo.append(el('h2',titulo),botao('Fechar',()=>d.close()));d.append(topo,el('p',ajuda));
  d.addEventListener('close',()=>d.remove());(document.fullscreenElement||document.body).append(d);d.showModal();return d;
 }

 // ---------- Pl@ntNet ----------
 let tela=null;
 const espera=ms=>new Promise(r=>setTimeout(r,ms));
 async function fotografa(frame){
  if(!navigator.mediaDevices?.getDisplayMedia)throw Error('Este navegador não deixa capturar a tela.');
  if(!tela?.active){tela=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser'},audio:false,preferCurrentTab:true,selfBrowserSurface:'include'});}
  if(!document.fullscreenElement)frame.scrollIntoView({block:'center'});
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.srcObject=tela;await v.play();await espera(450);
  const img=document.createElement('canvas'),q=frame.getBoundingClientRect(),k=v.videoWidth/innerWidth;
  // Se a pessoa escolheu outra janela, a proporção não bate: mostra tudo para ela enquadrar.
  const aba=tela.getVideoTracks()[0]?.getSettings?.().displaySurface==='browser'&&Math.abs(v.videoHeight/innerHeight/k-1)<.04;
  const x=aba?Math.max(0,q.left):0,y=aba?Math.max(0,q.top):0,w=aba?Math.min(innerWidth,q.right)-x:v.videoWidth/k,h=aba?Math.min(innerHeight,q.bottom)-y:v.videoHeight/k;
  img.width=Math.round(w*k);img.height=Math.round(h*k);img.getContext('2d').drawImage(v,x*k,y*k,w*k,h*k,0,0,img.width,img.height);v.pause();v.srcObject=null;return img;
 }
 async function daFoto(blob){const b=await createImageBitmap(blob),c=document.createElement('canvas');c.width=b.width;c.height=b.height;c.getContext('2d').drawImage(b,0,0);b.close();return c;}
 async function analisa(img,r){
  const e=Math.min(1,1280/Math.max(r.w,r.h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(r.w*e));c.height=Math.max(1,Math.round(r.h*e));
  c.getContext('2d').drawImage(img,r.x,r.y,r.w,r.h,0,0,c.width,c.height);
  const blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Imagem inválida.')),'image/jpeg',.92)),f=new FormData();f.append('images',blob,'arvore.jpg');f.append('organs','auto');
  const res=await fetch('/api/plant/identify',{method:'POST',body:f,credentials:'same-origin'}),d=await res.json().catch(()=>({}));if(!res.ok)throw Error(d.error||'A identificação falhou.');
  return (d.results||[]).map(x=>{const s=x.species||{},cientifico=s.scientificNameWithoutAuthor||s.scientificName||'',comum=s.commonNames?.[0]||'',nome=root.CampoEspecies.nome([comum,cientifico].filter(Boolean).join(' · '));
   return {nome,vera:root.CampoEspecies.CATALOGO.includes(nome),comum,cientifico,score:Number.isFinite(x.score)?x.score:null,fotos:(x.images||[]).map(i=>i?.url?.s||i?.url?.m).filter(u=>/^https:\/\//.test(u||'')).slice(0,3)};}).filter(x=>x.cientifico).slice(0,5);
 }
 function plantnet({frame,usar}){
  const d=janela('Identificar pelo Pl@ntNet','Arraste um quadro em volta da copa (só a árvore que você quer) e clique em Identificar.');
  const estado=el('p');estado.setAttribute('role','status');const area=el('div','','id-quadro'),acoes=el('div','','id-botoes'),lista=el('div','','id-candidatos');
  const arq=el('input');arq.type='file';arq.accept='image/*';arq.hidden=true;let img=null,marca=null,r=null,ini=null;
  const caixa=el('div','','id-marca');
  function mostra(c){img=c;r=null;caixa.hidden=true;lista.replaceChildren();area.replaceChildren(c,caixa);ok.disabled=false;estado.textContent='';}
  const ponto=e=>{const q=img.getBoundingClientRect();return {x:limite(e.clientX-q.left,0,q.width),y:limite(e.clientY-q.top,0,q.height)};};
  area.onpointerdown=e=>{if(!img||e.button)return;e.preventDefault();ini=ponto(e);area.setPointerCapture(e.pointerId);};
  area.onpointermove=e=>{if(!ini)return;marca=ponto(e);caixa.hidden=false;Object.assign(caixa.style,{left:Math.min(ini.x,marca.x)+'px',top:Math.min(ini.y,marca.y)+'px',width:Math.abs(ini.x-marca.x)+'px',height:Math.abs(ini.y-marca.y)+'px'});};
  area.onpointerup=area.onpointercancel=()=>{if(!ini)return;if(marca){r=recorte(ini,marca,img.getBoundingClientRect(),img);if(r.w<40||r.h<40){r=null;caixa.hidden=true;}}ini=marca=null;};
  const ok=botao('Identificar',async()=>{
   ok.disabled=true;estado.textContent='Analisando no Pl@ntNet…';lista.replaceChildren();
   try{
    const l=await analisa(img,r||{x:0,y:0,w:img.width,h:img.height});estado.textContent=l.length?'Clique no nome certo. A afinidade é do modelo; confira pela imagem.':'O Pl@ntNet não reconheceu. Aproxime a folhagem e tente outro quadro.';
    lista.replaceChildren(...l.map(x=>{const b=botao('',()=>{usar(x.nome);d.close();},'id-candidato');b.disabled=!x.vera;b.append(el('strong',(x.vera?x.nome:x.comum||x.cientifico)+(x.score===null?'':' · '+Math.round(x.score*100)+'%')),el('small',x.cientifico+(x.vera?'':' · não está na lista do VERA')));const g=el('span');for(const u of x.fotos){const i=el('img');i.src=u;i.alt='';i.loading='lazy';i.referrerPolicy='no-referrer';g.append(i);}b.append(g);return b;}));
   }catch(e){estado.textContent=e.message;}ok.disabled=false;
  },'primary');ok.disabled=true;
  const captura=async()=>{d.close();await espera(50);abre();};
  const abre=()=>plantnet({frame,usar});
  const recebe=async b=>{try{mostra(await daFoto(b));}catch{estado.textContent='Não consegui abrir essa imagem.';}};
  arq.onchange=()=>{if(arq.files[0])void recebe(arq.files[0]);};
  const cola=e=>{const i=[...(e.clipboardData?.items||[])].find(x=>x.type.startsWith('image/'));if(i){e.preventDefault();void recebe(i.getAsFile());}};
  document.addEventListener('paste',cola);d.addEventListener('close',()=>{document.removeEventListener('paste',cola);if(img)img.width=img.height=0;});
  acoes.append(ok,botao('Capturar de novo',captura),botao('Escolher foto',()=>arq.click()));d.append(area,acoes,estado,lista,arq);
  // A janela sai da frente enquanto a imagem da rua é capturada.
  d.style.visibility='hidden';d.classList.add('id-pn','capturando');
  fotografa(frame).then(mostra).catch(()=>{area.replaceChildren(el('p','Sem captura da tela. Use Win + Shift + S na árvore e cole aqui com Ctrl + V, ou escolha uma foto.'));}).finally(()=>{d.style.visibility='';d.classList.remove('capturando');});
  return {mostra,d};
 }

 // Tela cheia própria: na do Google nenhum botão nosso recebe clique. Aqui vão junto a barra e o Pl@ntNet.
 function telaCheia(foto,frame,usar){
  const box=el('div','','id-rua'),barra=foto===frame?el('div','','rua-arvore-barra'):foto.querySelector('.rua-arvore-barra');frame.allowFullscreen=false;frame.removeAttribute('allow');
  const abre=botao('⛶',()=>document.fullscreenElement?document.exitFullscreen():box.requestFullscreen().catch(()=>{}),'id-expande');abre.title='Tela cheia';abre.setAttribute('aria-label','Tela cheia');
  const pn=botao('🌿 Identificar pelo Pl@ntNet',()=>plantnet({frame,usar:async n=>{if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});usar(n);}}),'primary id-so-cheia');
  box.append(foto,abre);if(foto===frame)box.append(barra);barra.append(pn);return box;
 }

 // ---------- Reposicionar ----------
 let rede=null;
 function redeMT(){
  return rede??=(async()=>{
   const guardada=await new Promise(ok=>{try{const q=indexedDB.open('campo-route-geometry',1);q.onupgradeneeded=()=>{q.transaction.abort();};q.onerror=()=>ok(null);q.onsuccess=()=>{try{const g=q.result.transaction('packages').objectStore('packages').get('mt');g.onsuccess=()=>{ok(g.result?.bytes||null);q.result.close();};g.onerror=()=>ok(null);}catch{ok(null);}};}catch{ok(null);}});
   const le=async b=>JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text()).rows;
   if(guardada)try{return await le(guardada);}catch{}
   const r=await fetch('/api/routes/geometry',{credentials:'same-origin'});if(!r.ok)throw Error('rede');return le(await r.arrayBuffer());
  })().catch(()=>{rede=null;return [];});
 }
 function reposicionar({t,outras,salvar}){
  const L=root.L,c=root.CampoRuaArvore.camera(t),d=janela('Reposicionar · poste '+t.pole,'Clique no mapa em cima da árvore certa: a que a copa chega na rede. A imagem gira sozinha para ela.');
  const corpo=el('div','','id-repos'),mapaEl=el('div','','id-mapa'),foto=el('iframe');foto.title='Street View apontado para o ponto novo';foto.referrerPolicy='no-referrer-when-downgrade';corpo.append(mapaEl,foto);
  const med=el('div','','id-medidas'),campos={};for(const [k,n] of [['height','Altura (m)'],['mtDistance','Distância da MT (m)'],['btDistance','Distância da BT (m)']]){const l=el('label',n),i=el('input');i.inputMode='decimal';i.value=String(t[k]??'').replace('.',',');l.append(i);med.append(l);campos[k]=i;}
  const estado=el('p');estado.setAttribute('role','status');let p={lat:t.lat,lon:t.lon},cam=c?{heading:c.heading,pitch:c.pitch,fov:c.fov}:null,mexeu=false,tempo=null;
  const ok=botao('Salvar ponto',async()=>{
   const m={};for(const [k,i] of Object.entries(campos)){const antes=String(t[k]??''),v=i.value.trim();if(v.replace(',','.')===antes)continue;const n=numero(v);if(n===null){estado.textContent='Confira o campo '+i.parentNode.firstChild.textContent+'.';i.focus();return;}m[k]=n;}
   if(!mexeu&&!Object.keys(m).length){estado.textContent='Clique no mapa em cima da árvore certa.';return;}
   ok.disabled=true;estado.textContent='Salvando…';const erro=await salvar(r=>reposiciona(r,p,mexeu?cam:null,m));if(erro){estado.textContent='Não salvou: '+erro;ok.disabled=false;}else d.close();
  },'primary');
  const acoes=el('div','','id-botoes');acoes.append(ok,botao('Cancelar',()=>d.close()));d.append(corpo,med,acoes,estado);
  const mapa=L.map(mapaEl,{preferCanvas:true,zoomControl:true}).setView([t.lat,t.lon],20);L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',{maxZoom:22,maxNativeZoom:20,attribution:'© Google'}).addTo(mapa);
  for(const o of outras)if(metros(t,o)<120)L.circleMarker([o.lat,o.lon],{radius:6,color:'#fff',weight:2,fillColor:'#176348',fillOpacity:1}).bindTooltip((o.species||'Sem espécie')+' · '+o.pole).addTo(mapa);
  if(c)L.circleMarker([c.lat,c.lon],{radius:5,color:'#fff',weight:2,fillColor:'#1a73e8',fillOpacity:1}).bindTooltip('De onde a foto foi tirada').addTo(mapa);
  const visada=c?L.polyline([[c.lat,c.lon],[t.lat,t.lon]],{color:'#1a73e8',dashArray:'5 5',weight:2,interactive:false}).addTo(mapa):null;
  const pino=L.marker([t.lat,t.lon],{draggable:true,zIndexOffset:1000,icon:L.divIcon({className:'id-pino',iconSize:[26,26],iconAnchor:[13,13]})}).addTo(mapa);
  const aponta=()=>{if(c)foto.src=root.CampoRuaArvore.quadro({...c,...cam},Math.max(55,cam.fov));};
  function move(q){
   p={lat:q.lat,lon:q.lng};mexeu=true;pino.setLatLng(q);visada?.setLatLngs([[c.lat,c.lon],q]);
   const v=outras.map(o=>[metros(p,o),o]).sort((a,b)=>a[0]-b[0])[0];
   estado.textContent='Ponto movido '+Math.round(metros(t,p))+' m.'+(v&&v[0]<5?' Atenção: já existe '+(v[1].species||'uma árvore')+' do poste '+v[1].pole+' a '+Math.round(v[0])+' m. Pode ser a mesma.':'');
   if(c){cam=mira(c,p,numero(campos.height.value)||t.height);clearTimeout(tempo);tempo=setTimeout(aponta,350);}
  }
  mapa.on('click',e=>move(e.latlng));pino.on('dragend',()=>move(pino.getLatLng()));
  if(c)aponta();else foto.src='https://www.google.com/maps?layer=c&cbll='+t.lat+','+t.lon+'&cbp=11,0,0,0,0&output=svembed';
  setTimeout(()=>mapa.invalidateSize(),60);
  void redeMT().then(rows=>{if(!d.isConnected)return;for(const l of perto(rows,t)){const xy=l[10],g=[];for(let i=0;i<xy.length;i+=2)g.push([xy[i+1]/1e6,xy[i]/1e6]);L.polyline(g,{color:'#00e5ff',weight:3,interactive:false}).addTo(mapa);for(const q of [g[0],g.at(-1)])L.circleMarker(q,{radius:4,color:'#000',weight:1,fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(mapa);}});
  d.addEventListener('close',()=>{clearTimeout(tempo);mapa.remove();});
  return {move,mapa,d};
 }
 Object.assign(api,{plantnet,telaCheia,reposicionar,redeMT});
})(typeof globalThis!=='undefined'?globalThis:self);
