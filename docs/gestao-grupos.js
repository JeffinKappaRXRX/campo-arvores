'use strict';
// Mapa da gestão: agrupamento por área da tela e desenho rápido das árvores (carimbo pronto em vez de redesenhar cada contorno).
(function(root){
 const CELL=80;
 const whole=typeof Intl!=='undefined'?new Intl.NumberFormat('pt-BR'):{format:String};
 function project(lat,lon,zoom){
  const sine=Math.sin(Math.max(-85,Math.min(85,lat))*Math.PI/180),scale=256*2**zoom;
  return [(lon+180)/360*scale,(.5-Math.log((1+sine)/(1-sine))/(4*Math.PI))*scale];
 }
 // Até quantas árvores soltas cabem na vista. De perto mostra uma a uma, como no app de inspeção.
 const limit=zoom=>zoom>=17?1500:zoom>=16?600:180;
 // items: [{lat,lon,weight,bounds:[oeste,sul,leste,norte],kind,ref}]. Cada grupo guarda o total por tipo e a área real dos pontos.
 function clusters(items,zoom,cell=CELL){
  const groups=new Map();
  for(const item of items){
   const [x,y]=project(item.lat,item.lon,zoom),key=Math.floor(x/cell)+':'+Math.floor(y/cell),weight=item.weight||1;
   let group=groups.get(key);
   if(!group)groups.set(key,group={key:zoom+':'+key,count:0,lat:0,lon:0,west:180,south:90,east:-180,north:-90,kinds:{},only:null,size:0});
   const [west,south,east,north]=item.bounds||[item.lon,item.lat,item.lon,item.lat];
   group.count+=weight;group.lat+=item.lat*weight;group.lon+=item.lon*weight;group.size++;
   group.west=Math.min(group.west,west);group.south=Math.min(group.south,south);
   group.east=Math.max(group.east,east);group.north=Math.max(group.north,north);
   group.kinds[item.kind]=(group.kinds[item.kind]||0)+weight;
   group.only=group.size===1?item:null;
  }
  return [...groups.values()].map(group=>({...group,lat:group.lat/group.count,lon:group.lon/group.count}));
 }
 const same=(a,b)=>a.count===b.count&&a.lat===b.lat&&a.lon===b.lon&&a.label===b.label&&a.west===b.west&&a.north===b.north;
 const icons=new Map();
 // offset separa os números de camadas diferentes que caem no mesmo lugar.
 function marker(group,{pane,kind='',offset=[0,0],prefix='',ignore}){
  const text=prefix+(group.count>=100000?Math.round(group.count/1000)+' mil':whole.format(group.count)),size=text.length>4?42:text.length>2?35:29,key=kind+'|'+text;
  if(!icons.has(key))icons.set(key,L.divIcon({className:'control-cluster tree-cluster '+kind,html:text,iconSize:[size,size],iconAnchor:[size/2-offset[0],size/2-offset[1]]}));
  return L.marker([group.lat,group.lon],{pane,icon:icons.get(key),title:group.label||'',bubblingMouseEvents:true}).on('click',function(event){
   if(ignore?.())return;
   L.DomEvent.stopPropagation(event.originalEvent||event);if(event.originalEvent)L.DomEvent.preventDefault(event.originalEvent);
   const map=this._map;map?.fitBounds([[group.south,group.west],[group.north,group.east]],{padding:[45,45],maxZoom:Math.min(20,map.getZoom()+3)});
  });
 }
 // Carimbos: cada combinação de cor, tamanho e contorno é desenhada uma vez e depois só copiada.
 const sprites=new Map();
 function stamp(context,point,radius,{grouped=false,fill='#8c9a92',halo='#fff',haloWidth=2.2,line='',lineWidth=1.3,dash=null}={}){
  const ratio=Math.max(1,Math.min(3,Math.ceil(root.devicePixelRatio||1))),r=Math.round(radius*2)/2;
  const key=[ratio,r,grouped,fill,halo,haloWidth,line,lineWidth,dash].join('|');
  let sprite=sprites.get(key);
  if(!sprite){
   const scale=r/12*1.15,size=Math.ceil(24*scale+6),canvas=document.createElement('canvas');
   canvas.width=canvas.height=size*ratio;
   const c=canvas.getContext('2d'),shape=new Path2D(CampoTreeMapIcon.path(grouped));
   c.scale(ratio,ratio);c.translate(size/2-12*scale,size/2-12*scale);c.scale(scale,scale);c.lineJoin='round';
   c.lineWidth=haloWidth;c.strokeStyle=halo;c.stroke(shape);c.fillStyle=fill;c.fill(shape);
   if(line){c.setLineDash(dash||[]);c.lineWidth=lineWidth;c.strokeStyle=line;c.stroke(shape);}
   sprites.set(key,sprite={canvas,size});
  }
  context.drawImage(sprite.canvas,point.x-sprite.size/2,point.y-sprite.size/2,sprite.size,sprite.size);
 }
 root.GestaoGrupos={clusters,limit,marker,same,stamp,format:value=>whole.format(value||0)};
 if(typeof module!=='undefined')module.exports=root.GestaoGrupos;
})(globalThis);
