'use strict';
// Foto ampliada da gestão: zoom (botões, roda do mouse, duplo clique), arrastar e as outras fotos do mesmo poste.
// As fotos só são baixadas quando a pessoa passa para elas.
window.GestaoVisor=(()=>{
 const $=id=>document.getElementById(id),dialog=$('photoDialog'),image=$('largePhoto');
 if(!dialog||!image)return null;
 const canvas=image.parentElement,MAX=5;let zoom=1,items=[],index=0,serial=0,drag=null;
 const bar=document.createElement('div');bar.className='visor-tools';
 bar.innerHTML='<button type="button" data-v="prev" aria-label="Foto anterior">‹</button><button type="button" data-v="out" aria-label="Reduzir">−</button><output>100%</output><button type="button" data-v="in" aria-label="Ampliar">＋</button><button type="button" data-v="next" aria-label="Próxima foto">›</button><span role="status"></span>';
 canvas.after(bar);
 const b=Object.fromEntries([...bar.querySelectorAll('button')].map(x=>[x.dataset.v,x])),out=bar.querySelector('output'),note=bar.querySelector('span');
 function setZoom(value,event){
  const old=zoom,box=canvas.getBoundingClientRect(),x=event?event.clientX-box.left:box.width/2,y=event?event.clientY-box.top:box.height/2;
  zoom=Math.min(MAX,Math.max(1,value));image.classList.toggle('zoomed',zoom>1);image.style.width=zoom>1?zoom*100+'%':'';
  canvas.scrollLeft=(canvas.scrollLeft+x)*zoom/old-x;canvas.scrollTop=(canvas.scrollTop+y)*zoom/old-y;
  out.textContent=Math.round(zoom*100)+'%';b.out.disabled=zoom<=1;b.in.disabled=zoom>=MAX;
 }
 function paint(){const many=items.length>1;b.prev.hidden=b.next.hidden=!many;b.prev.disabled=index===0;b.next.disabled=index>=items.length-1;note.textContent=many?'Foto '+(index+1)+' de '+items.length+(items[index].label?' · '+items[index].label:''):'';}
 async function go(step){
  const target=index+step;if(target<0||target>=items.length)return;
  const token=++serial;index=target;paint();setZoom(1);
  try{const src=await items[index].load();if(token!==serial||!dialog.open)return;if(!src)throw Error();image.src=src;}
  catch{if(token===serial){image.removeAttribute('src');note.textContent+=' · foto indisponível';}}
 }
 b.prev.onclick=()=>void go(-1);b.next.onclick=()=>void go(1);b.in.onclick=()=>setZoom(zoom+.5);b.out.onclick=()=>setZoom(zoom-.5);
 canvas.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*(e.deltaY<0?1.2:1/1.2),e);},{passive:false});
 image.ondblclick=e=>setZoom(zoom>1?1:2.5,e);image.draggable=false;
 canvas.addEventListener('pointerdown',e=>{if(zoom>1&&e.pointerType==='mouse'){drag=[e.clientX,e.clientY,canvas.scrollLeft,canvas.scrollTop];canvas.setPointerCapture(e.pointerId);}});
 canvas.addEventListener('pointermove',e=>{if(drag){canvas.scrollLeft=drag[2]-(e.clientX-drag[0]);canvas.scrollTop=drag[3]-(e.clientY-drag[1]);}});
 for(const name of ['pointerup','pointercancel'])canvas.addEventListener(name,()=>{drag=null;});
 dialog.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')void go(-1);else if(e.key==='ArrowRight')void go(1);else if(e.key==='+')setZoom(zoom+.5);else if(e.key==='-')setZoom(zoom-.5);});
 dialog.addEventListener('close',()=>{serial++;items=[];drag=null;});
 const SAFE=/^data:image\/(?:jpe?g|png|webp);base64,[a-z0-9+/=]+$/i;
 const shared=(id,asset)=>async()=>{const {image}=await window.CampoControl.api('/api/shared/photo?id='+encodeURIComponent(id)+'&asset='+encodeURIComponent(asset));return SAFE.test(image)?image:null;};
 const historical=id=>async()=>{const {image}=await window.CampoControl.api('/api/vera/photo?id='+encodeURIComponent(id));return SAFE.test(image)?image:null;};
 // Outras árvores do mesmo poste. Cada uma entra com a foto do campo ou, na falta, a do levantamento.
 function samePole(pole,exceptId){
  const id=v=>window.CampoPolePruning?.postId(v)||'',wanted=id(pole);if(!wanted)return [];
  const skip=String(exceptId||'').replace(/^vera-/,''),list=[];
  for(const t of window.CampoParque?.unifiedSnapshot?.()?.trees||[]){
   if(id(t.poste)!==wanted||String(t.id).replace(/^vera-/,'')===skip||t.campoId&&String(t.campoId).replace(/^vera-/,'')===skip)continue;
   const label='mesmo poste: '+(t.especies||'árvore');
   if(t.photoAsset)list.push({label,load:shared(t.campoId||t.id,t.photoAsset)});
   else if(t.origem!=='Campo (prévia)')list.push({label,load:historical(t.id)});
   if(list.length>=20)break;
  }
  return list;
 }
 function open(src,own,at,pole,id){
  serial++;items=[...(own.length?own:[{load:async()=>src}]),...samePole(pole,id)];index=own.length?at:0;
  image.src=src;if(!dialog.open)dialog.showModal();zoom=1;setZoom(1);paint();
 }
 return {open,shared,historical};
})();
