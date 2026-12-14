'use strict';
const CampoRoutes=(()=>{
 const FULL=10000;
 const text=(value,max=100)=>String(value??'').trim().slice(0,max);
 const key=value=>text(value,100).toUpperCase();
 const blockCode=value=>{const code=key(value);return /^(?:0|-+|SEM (?:CHAVE|BLOCO)|NULL|N[/]?A)$/.test(code)?'':code;};
 const codes=value=>[...new Set(String(value??'').toUpperCase().split(/[\s,;]+/).filter(Boolean))];
 const sections=values=>[...new Set(values.map(v=>key(v).replace(/^T\s*/, '').replace(/\.0+$/, '')).filter(v=>['1','2','3'].includes(v)))].sort();
 const sectionLabel=route=>(route.sections||[route.section]).map(s=>'T'+s).join(' + ');
 const DEFAULT_BUFFER=30;
 const bufferMetres=value=>Number.isFinite(Number(value))&&Number(value)>=5&&Number(value)<=200?Number(value):DEFAULT_BUFFER;
 const identifier=value=>/^[A-Za-z0-9_.:-]{1,100}$/.test(value||'');
 const comparePoint=(a,b)=>a[0]-b[0]||a[1]-b[1];
 const distance=(a,b)=>{
  const rad=Math.PI/180, dy=(b[1]-a[1])*rad, dx=(b[0]-a[0])*rad;
  const x=Math.sin(dy/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dx/2)**2;
  return 12742000*Math.asin(Math.min(1,Math.sqrt(x)));
 };
 function span(raw){
  const id=text(raw.id),metres=Number(raw.metres),line=raw.line;
  if(!identifier(id)||!Number.isFinite(metres)||metres<=0||metres>50000||
   !Array.isArray(line)||line.length<2||line.length>300||line.some(p=>!Array.isArray(p)||p.length!==2||
    !Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90))throw Error('Vão sem ID, extensão ou geometria válida.');
  if(line.every(p=>comparePoint(p,line[0])===0))throw Error('Vão sem geometria linear.');
  const inverted=comparePoint(line[0],line.at(-1))>0;
  const poles=Array.isArray(raw.poles)?[...new Set(raw.poles.map(p=>text(p)))].filter(identifier).slice(0,2):[];
  const parallel=[];
  if(poles.length===2&&Array.isArray(raw.parallel))for(const peer of raw.parallel.slice(0,15)){
   const peerId=text(peer?.id),peerMetres=Number(peer?.metres),feeder=key(peer?.feeder);
   if(peerId!==id&&identifier(peerId)&&feeder&&feeder!==key(raw.feeder)&&peerMetres>0&&peerMetres<=50000&&!parallel.some(p=>p.id===peerId))parallel.push({id:peerId,feeder,metres:peerMetres,flip:peer.flip===true,...(peer.estimated?{estimated:true}:{})});
  }
  return {id,metres,feeder:key(raw.feeder),locality:key(raw.locality),block:key(raw.block),zone:key(raw.zone),section:key(raw.section).replace(/^T/,'').trim(),
   ...(raw.estimated?{estimated:true}:{}),...(poles.length?{poles}:{}),...(parallel.length?{parallel}:{}),line:inverted?[...line].reverse():line,reverse:Boolean(raw.reverse)!==inverted};
 }
 const first=s=>s.line[s.reverse?s.line.length-1:0],last=s=>s.line[s.reverse?0:s.line.length-1];
 function feature(f){
  const p=Object.fromEntries(Object.entries(f.properties||{}).map(([k,v])=>[k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,''),v]));
  const line=continuousLine(f.geometry);
  if(!line)throw Error('O vão MT precisa de uma geometria linear contínua.');
  const layer=key(f.properties?._class||f.properties?._layer);
  if(layer&&!/(^MT$|VAO.*MT|REDE.*MT)/.test(layer))throw Error('Selecione um vão de MT.');
  const numeric=v=>Number(String(v??'').trim().replace(',','.'));
  const recorded=[p.redecompm,p.comprimentoatual,p.comprimentom,p.comprimento,p.extensaom,p.extensao,p.routemetres,numeric(p.redecompkm)*1000].map(numeric).find(value=>Number.isFinite(value)&&value>0);
  const estimated=!(recorded>0);
  const metres=estimated?line.slice(1).reduce((total,point,i)=>total+distance(line[i],point),0):recorded;
  const rawZone=key(p.routezone??p.zona??p.urbanorural);
  const zone=['U','URBANA'].includes(rawZone)?'URBANO':rawZone==='R'?'RURAL':rawZone;
  return span({poles:p.routepoles,parallel:p.routeparallel,id:p.routeid??p.id??p.idvao??p.idvaomt??p.gisid??p.idtrecho??p.idsegmento??p.objectid,metres,line,estimated,feeder:p.routefeeder??p.alimentador??p.feeder,
   locality:p.routelocality??p.localidade??p.cidade,block:p.routeblock??p.namebloco??p.bloco??p.chave,zone:['URBANO','RURAL'].includes(zone)?zone:'',section:sections([p.routesection??p.tipotrecho??p.trecho])[0]});
 }
 const metres=spans=>spans.reduce((sum,span)=>sum+span.metres,0);
 const isInspectionComplete=(done,total)=>total>0&&done-total*.9>Math.max(1e-8,total*1e-12);
 const plannedRouteMetres=parts=>parts.reduce((sum,part)=>sum+(part.pendingAtDispatchMetres??metres(part.spans)),0);
 const pendingColor='#ee344a',confirmedColor='#168756',haloColor='#fff4f0';
 const routeMapColors={pending:pendingColor,confirmed:confirmedColor,historical:'#68788b',marked:'#397bdb'};
 function mapLines(spans,coverage,{historical,awaiting,marked={}}={}){
  const lines={pending:[],confirmed:[],historical:[],marked:[]};
  for(const span of spans){
   const confirmed=merge(coverage?.get(span.id)||[]);
   const history=uncoveredRanges(historical?.get(span.id)||[],confirmed);
   const saved=[...confirmed,...history];
   const staged=uncoveredRanges([...(awaiting?.get(span.id)||[]),...(Object.hasOwn(marked,span.id)?marked[span.id]:[])],saved);
   const pending=remaining([...saved,...staged]);
   for(const [state,items] of Object.entries({pending,confirmed,historical:history,marked:staged}))
    for(const [a,b] of items)lines[state].push(portion(span,a,b));
  }
  return lines;
 }
 function uncoveredRanges(ranges,covered){
  if(!ranges.length)return [];
  const gaps=remaining(covered);
  return merge(ranges).flatMap(([start,end])=>gaps.map(([a,b])=>[Math.max(a,start),Math.min(b,end)]).filter(([a,b])=>a<b));
 }
 function streetDirections(destination,origin,waypoints=[]){
  const coords=([lon,lat])=>lat.toFixed(6)+','+lon.toFixed(6);
  const options=new URLSearchParams({api:'1',destination:coords(destination),travelmode:'driving'});
  if(origin)options.set('origin',coords(origin));else options.set('dir_action','navigate');
  if(waypoints.length)options.set('waypoints',waypoints.slice(0,3).map(coords).join('|'));
  return 'https://www.google.com/maps/dir/?'+options;
 }
 function continuousLine(geometry){
  if(geometry?.type==='LineString')return geometry.coordinates.map(p=>p.slice(0,2));
  if(geometry?.type!=='MultiLineString'||!geometry.coordinates.length)return null;
  const [head,...tail]=geometry.coordinates.map(line=>line.map(p=>p.slice(0,2)));
  let line=head;
  while(tail.length){
   const end=line.at(-1),start=line[0];
   const i=tail.findIndex(part=>[start,end].some(a=>[part[0],part.at(-1)].some(b=>distance(a,b)<.25)));
   if(i<0)return null;
   const part=tail.splice(i,1)[0];
   if(distance(end,part[0])<.25)line=[...line,...part.slice(1)];
   else if(distance(end,part.at(-1))<.25)line=[...line,...[...part].reverse().slice(1)];
   else if(distance(start,part.at(-1))<.25)line=[...part.slice(0,-1),...line];
   else line=[...[...part].reverse().slice(0,-1),...line];
  }
  return line;
 }
 function campaignParts(routes){
  const groups=new Map();
  for(const route of routes){
   const legacy=/^([a-f0-9-]{36})-([1-9]\d*)$/i.exec(route.id);
   const code=route.campaign?.id||legacy?.[1]||route.id;
   if(!groups.has(code))groups.set(code,[]);
   groups.get(code).push(route);
  }
  return [...groups.values()].map(parts=>parts.sort((a,b)=>(a.campaign?.index||Number(a.id.split('-').at(-1))||0)-(b.campaign?.index||Number(b.id.split('-').at(-1))||0)));
 }
 function pendingPaths(spans,covered,marked={}){
  return spans.flatMap(s=>{
   const paths=remaining(merge([...(covered?.get(s.id)||[]),...(Object.hasOwn(marked,s.id)?marked[s.id]:[])])).map(([a,b])=>portion(s,a,b));
   return s.reverse?paths.reverse().map(line=>[...line].reverse()):paths;
  });
 }
 function roadStops(paths){
  const stops=[];let previous=null;
  for(const line of paths){
   if(!previous||distance(previous,line[0])>35)stops.push(line[0]);
   previous=line.at(-1);
   if(distance(stops.at(-1),previous)>=250)stops.push(previous);
  }
  const end=paths.at(-1)?.at(-1);
  if(end&&distance(stops.at(-1),end)>5)stops.push(end);
  return stops;
 }
 function bufferRings(spans,metres){
  if(!metres)return [];
  const result=[];
  for(const {line} of spans)for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],y=111195,x=y*Math.cos((a[1]+b[1])*Math.PI/360);
   const angle=Math.atan2((b[1]-a[1])*y,(b[0]-a[0])*x),ring=[];
   if(comparePoint(a,b)===0)continue;
   for(const [point,start] of [[b,angle-Math.PI/2],[a,angle+Math.PI/2]])for(let j=0;j<=8;j++){
    const t=start+j*Math.PI/8;
    ring.push([point[0]+metres*Math.cos(t)/x,point[1]+metres*Math.sin(t)/y]);
   }
   result.push([...ring,ring[0]]);
  }
  return result;
 }
 function routeTreeMatcher(groups){
  const byId=new Map(),grid=new Map(),wide=[],cell=.003;
  const add=(map,id,value)=>{
   if(!map.has(id))map.set(id,[]);
   map.get(id).push(value);
  };
  for(const {spans,buffer} of groups){
   const metres=bufferMetres(buffer),dy=metres/111000;
   for(const span of spans){
    const feeder=key(span.feeder),lat=span.line.map(p=>p[1]),lon=span.line.map(p=>p[0]);
    const spanId=key(span.id);
    if(spanId)add(byId,spanId,feeder);
    const dx=dy/Math.max(.01,Math.cos(Math.max(...lat.map(Math.abs))*Math.PI/180));
    const left=Math.floor((Math.min(...lon)-dx)/cell),right=Math.floor((Math.max(...lon)+dx)/cell);
    const bottom=Math.floor((Math.min(...lat)-dy)/cell),top=Math.floor((Math.max(...lat)+dy)/cell);
    const candidate={feeder,metres,line:{type:'LineString',coordinates:span.line}};
    if((right-left+1)*(top-bottom+1)>64){wide.push(candidate);continue;}
    for(let x=left;x<=right;x++)for(let y=bottom;y<=top;y++)add(grid,x+':'+y,candidate);
   }
  }
  return tree=>{
   const feeder=key(tree.feeder||tree.alimentador),span=key(tree.span||tree.vao);
   const matches=value=>!feeder||!value||feeder===value;
   if(byId.get(span)?.some(matches))return true;
   if(span||tree.lat==null||tree.lon==null||tree.lat===''||tree.lon==='')return false;
   const lat=Number(tree.lat),lon=Number(tree.lon);
   const local=grid.get(Math.floor(lon/cell)+':'+Math.floor(lat/cell))||[];
   return [...local,...wide].some(item=>matches(item.feeder)&&
    (CampoSpanQuality.measure(lat,lon,item.line)?.metres??Infinity)<=item.metres);
  };
 }
 // Area review only selects whole spans. Check every open interval between crossings
 // so a line whose endpoints lie inside a concave boundary is handled correctly.
 function spansInsideArea(spans,ring){
  const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
  const edges=ring.map((point,i)=>[point,ring[(i+1)%ring.length]]);
  const eps=1e-9;
  const contains=([x,y])=>{
   let inside=false;
   for(const [[ax,ay],[bx,by]] of edges){
    const dx=bx-ax,dy=by-ay;
    if(Math.abs(cross(dx,dy,x-ax,y-ay))<=eps*Math.hypot(dx,dy)&&x>=Math.min(ax,bx)-eps&&x<=Math.max(ax,bx)+eps&&y>=Math.min(ay,by)-eps&&y<=Math.max(ay,by)+eps)return true;
    if((ay>y)!==(by>y)&&x<ax+(y-ay)*dx/dy)inside=!inside;
   }
   return inside;
  };
  if(ring.length<3||Math.abs(edges.reduce((sum,[[ax,ay],[bx,by]])=>sum+cross(ax-ring[0][0],ay-ring[0][1],bx-ring[0][0],by-ring[0][1]),0))<eps*eps)return [];
  const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
  const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...ys),north=Math.max(...ys);
  return spans.filter(({line})=>{
   if(!line.every(([x,y])=>x>=west-eps&&x<=east+eps&&y>=south-eps&&y<=north+eps&&contains([x,y])))return false;
   for(let i=1;i<line.length;i++){
    const [x,y]=line[i-1],dx=line[i][0]-x,dy=line[i][1]-y,cuts=[0,1];
    for(const [[ax,ay],[bx,by]] of edges){
     const ex=bx-ax,ey=by-ay,den=cross(dx,dy,ex,ey);
     if(Math.abs(den)<=eps*eps)continue;
     const t=cross(ax-x,ay-y,ex,ey)/den,u=cross(ax-x,ay-y,dx,dy)/den;
     if(t>0&&t<1&&u>=-eps&&u<=1+eps)cuts.push(t);
    }
    cuts.sort((a,b)=>a-b);
    for(let j=1;j<cuts.length;j++){
     const mid=(cuts[j-1]+cuts[j])/2;
     if(!contains([x+mid*dx,y+mid*dy]))return false;
    }
   }
   return true;
  });
 }
 function spanAtPoint(spans,point,radius){
  const y=111195,x=y*Math.cos(point[1]*Math.PI/180);
  let picked=null,best=Infinity,second=Infinity;
  for(const span of spans){
   let nearest=Infinity;
   for(let i=1;i<span.line.length;i++){
    const [a,b]=[span.line[i-1],span.line[i]];
    const ax=(a[0]-point[0])*x,ay=(a[1]-point[1])*y,bx=(b[0]-point[0])*x,by=(b[1]-point[1])*y;
    if((ax>radius&&bx>radius)||(ax< -radius&&bx< -radius)||(ay>radius&&by>radius)||(ay< -radius&&by< -radius))continue;
    const dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy;
    const t=length?Math.max(0,Math.min(1,(-ax*dx-ay*dy)/length)):0;
    nearest=Math.min(nearest,Math.hypot(ax+t*dx,ay+t*dy));
   }
   if(nearest<best){second=best;best=nearest;picked=span;}
   else second=Math.min(second,nearest);
  }
  return best<=radius&&second-best>=1?picked:null;
 }
 // Treat the tapped spans as the first and last whole edges. A branch outside
 // the connecting path never adds coverage, and a loop with two paths requires review.
 function networkTrail(spans,startId,endId){
  const start=spans.find(s=>s.id===startId),end=spans.find(s=>s.id===endId);
  if(!start||!end||start.feeder!==end.feeder)return null;
  if(start===end)return {spans:[start],junctions:new Set()};
  const nodes=new Map(),starts=new Map();
  const endpoint=p=>p.map(n=>n.toFixed(5)).join(',');
  const add=(a,b,span)=>{
   if(!nodes.has(a))nodes.set(a,[]);
   if(!nodes.has(b))nodes.set(b,[]);
   nodes.get(a).push({to:b,span});nodes.get(b).push({to:a,span});
  };
  for(const span of spans){
   if(span.feeder!==start.feeder)continue;
   const a=endpoint(span.line[0]),b=endpoint(span.line.at(-1));
   if(span===start||span===end){
    const middle='span:'+span.id;
    starts.set(span.id,middle);add(a,middle,span);add(middle,b,span);
   }else if(a!==b)add(a,b,span);
  }
  const from=starts.get(startId),to=starts.get(endId),queue=[from],prev=new Map([[from,null]]);
  for(let i=0;i<queue.length&&!prev.has(to);i++)for(const link of nodes.get(queue[i])||[]){
   if(!prev.has(link.to)){prev.set(link.to,{node:queue[i],span:link.span});queue.push(link.to);}
  }
  if(!prev.has(to))return null;
  const vertices=[to],path=[];
  for(let n=to;n!==from;){
   const link=prev.get(n);
   path.push({span:link.span,from:link.node});vertices.push(link.node);n=link.node;
  }
  const pathIndex=new Map(vertices.map((v,i)=>[v,i])),seen=new Set();
  for(const [vertex,i] of pathIndex)for(const link of nodes.get(vertex)){
   const j=pathIndex.get(link.to),neighbor=prev.get(vertex)?.node===link.to?prev.get(vertex):prev.get(link.to)?.node===vertex?prev.get(link.to):null;
   if(j!==undefined){
    if(Math.abs(i-j)!==1||neighbor?.span!==link.span)return null;
    continue;
   }
   if(seen.has(link.to))continue;
   const branch=[link.to];seen.add(link.to);
   for(let at=0;at<branch.length;at++)for(const next of nodes.get(branch[at])){
    if(pathIndex.has(next.to)){
     if(next.to!==vertex)return null;
    }else if(!seen.has(next.to)){seen.add(next.to);branch.push(next.to);}
   }
  }
  path.reverse();
  return {spans:path.map(step=>step.span),junctions:new Set(path.filter(step=>nodes.get(step.from).length>2).map(step=>step.span.id))};
 }
 function matchedRanges(spans,previous,position){
  const lat=previous[1],y=111195,x=y*Math.cos(lat*Math.PI/180);
  const local=p=>[(p[0]-previous[0])*x,(p[1]-lat)*y];
  const [dx,dy]=local(position),step=Math.hypot(dx,dy);
  if(step<7||step>160)return [];
  const radius=14,results=[];
  for(const span of spans){
   const points=span.line.map(local);
   if(points.every(p=>p[0]<Math.min(0,dx)-radius)||points.every(p=>p[0]>Math.max(0,dx)+radius)||
    points.every(p=>p[1]<Math.min(0,dy)-radius)||points.every(p=>p[1]>Math.max(0,dy)+radius))continue;
   const ranges=[];let offset=0;
   for(let i=1;i<points.length;i++){
    const [ax,ay]=points[i-1],sx=points[i][0]-ax,sy=points[i][1]-ay,len=Math.hypot(sx,sy);
    if(!len)continue;
    const from=(-ax*sx-ay*sy)/len,to=((dx-ax)*sx+(dy-ay)*sy)/len;
    const a=Math.max(0,Math.min(from,to)),b=Math.min(len,Math.max(from,to));
    const distanceFromTrack=t=>Math.abs((ax+sx*t/len)*dy-(ay+sy*t/len)*dx)/step;
    if(b-a>=Math.min(7,len*.75)&&Math.abs(to-from)>=step*.8&&distanceFromTrack(a)<=radius&&distanceFromTrack(b)<=radius){
     ranges.push([offset+a,offset+b]);
    }
    offset+=len;
   }
   const valid=ranges.map(([a,b])=>[Math.round(FULL*a/offset),Math.round(FULL*b/offset)]).filter(([a,b])=>a<b);
   if(valid.length)results.push({spanId:span.id,ranges:merge(valid)});
  }
  if(results.length<2)return results;
  // A GPS sample may cross several consecutive spans. Separate or overlapping paths remain ambiguous.
  const byId=new Map(spans.map(span=>[span.id,span]));
  const endpoints=results.map(({spanId})=>{const {line}=byId.get(spanId);return [line[0],line.at(-1)];});
  const links=endpoints.map(()=>[]);
  for(let i=0;i<endpoints.length;i++)for(let j=i+1;j<endpoints.length;j++){
   const [a,b]=endpoints[i],[c,d]=endpoints[j];
   const ac=distance(a,c)<3,ad=distance(a,d)<3,bc=distance(b,c)<3,bd=distance(b,d)<3;
   if(ac&&bd||ad&&bc)return [];
   if(ac||ad||bc||bd){links[i].push(j);links[j].push(i);}
  }
  if(links.some(neighbours=>neighbours.length>2))return [];
  const reached=new Set([0]),queue=[0];
  for(const i of queue)for(const j of links[i])if(!reached.has(j)){reached.add(j);queue.push(j);}
  return reached.size===results.length?results:[];
 }
 function routeParts(spans){
  const parts=[];let part=[],bytes=0;
  const encoder=new TextEncoder();
  for(const span of spans){
   const size=encoder.encode(JSON.stringify(span)).length+1;
   if(part.length===250||bytes+size>440000){parts.push(part);part=[];bytes=0;}
   part.push(span);bytes+=size;
  }
  if(part.length)parts.push(part);
  return parts;
 }
 function order(spans,keys,start){
  const rank=new Map(keys.map((k,i)=>[k,i])),groups=new Map(),result=[];
  for(const s of spans){
   const group=rank.has(s.block)?rank.get(s.block):s.feeder+"|"+s.block;
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push(s);
  }
  for(const group of [...groups.keys()].sort((a,b)=>(typeof a==='number'?a:keys.length)-(typeof b==='number'?b:keys.length))){
   const pending=new Set(groups.get(group)),ends=new Map();
   const coordinate=p=>p.map(n=>n.toFixed(5)).join(',');
   for(const s of pending)for(const p of [first(s),last(s)]){
    const key=coordinate(p);if(!ends.has(key))ends.set(key,new Set());ends.get(key).add(s);
   }
   if(!start){
    const s=[...pending].find(s=>ends.get(coordinate(first(s))).size===1||ends.get(coordinate(last(s))).size===1)||pending.values().next().value;
    pending.delete(s);
    const reverse=ends.get(coordinate(first(s))).size!==1&&ends.get(coordinate(last(s))).size===1;
    const initial={...s,reverse:s.reverse!==reverse};
    result.push(initial);start=last(initial);
   }
   while(pending.size){
    let nearest=Infinity,chosen,reverse=false;
    const connected=[...(ends.get(coordinate(start))||[])].filter(s=>pending.has(s));
    for(const s of connected.length?connected:pending){
     const a=distance(start,first(s)),b=distance(start,last(s));
     if(Math.min(a,b)<nearest){nearest=Math.min(a,b);chosen=s;reverse=b<a;}
    }
    pending.delete(chosen);
    const next={...chosen,reverse:chosen.reverse!==reverse};
    result.push(next);start=last(next);
   }
  }
  return result;
 }
 // Direct the selected network from the confirmed substation outlet. Unrooted, cyclic
 // or disconnected sections remain available for manual/GPS inspection.
 function directedRoute(spans,outlet){
  if(!Array.isArray(outlet)||outlet.length!==2||!outlet.every(Number.isFinite))return null;
  const nodes=new Map(),pointKey=p=>p.map(n=>n.toFixed(5)).join(',');
  const node=p=>{
   const id=pointKey(p);
   if(!nodes.has(id))nodes.set(id,{id,point:p,edges:[],depth:0,children:[]});
   return nodes.get(id);
  };
  for(const span of spans){
   const a=node(span.line[0]),b=node(span.line.at(-1)),edge={span,a,b};
   a.edges.push(edge);b.edges.push(edge);
  }
  const roots=[...nodes.values()].filter(n=>n.edges.length===1&&n.edges[0].span.section==='1')
   .map(n=>({n,d:distance(n.point,outlet)})).filter(x=>x.d<=35).sort((a,b)=>a.d-b.d);
  if(!roots.length||roots.length>1&&roots[1].d-roots[0].d<3)return null;
  const root=roots[0].n,feeder=root.edges[0].span.feeder,walk=[root],seen=new Set([root]);
  for(let at=0;at<walk.length;at++){
   const n=walk[at];
   for(const edge of n.edges){
    if(edge===n.parent||edge.span.feeder!==feeder)continue;
    const next=edge.a===n?edge.b:edge.a;
    if(seen.has(next))return null;
    seen.add(next);walk.push(next);next.parent=edge;
    const directed={edge,from:n,to:next};
    n.children.push(directed);
   }
  }
  const orderOf=link=>Number(link.edge.span.section)||4;
  for(const n of [...walk].reverse()){
   n.children.sort((a,b)=>orderOf(a)-orderOf(b)||(b.edge.span.metres+b.to.depth)-(a.edge.span.metres+a.to.depth)||a.edge.span.id.localeCompare(b.edge.span.id));
   if(n.children.length)n.depth=n.children[0].edge.span.metres+n.children[0].to.depth;
  }
  return {root,feeder};
 }
 function lateralKeySpans(spans,outlet){
  const network=directedRoute(spans,outlet);
  if(!network)return null;
  const pending=[{node:network.root,lateral:false,block:'',keyed:false}],held=new Set();
  for(let at=0;at<pending.length;at++){
   const parent=pending[at];
   for(const [i,{edge,to}] of parent.node.children.entries()){
    const span=edge.span,block=blockCode(span.block),lateral=parent.lateral||i>0;
    const keyed=lateral&&Boolean(block)&&(parent.keyed||block!==parent.block);
    if(keyed)held.add(span.id);
    pending.push({node:to,lateral,block,keyed});
   }
  }
  return held;
 }
 function outletOrder(spans,outlet){
  const network=directedRoute(spans,outlet);
  if(!network)return spans;
  const pending=[...network.root.children].reverse(),oriented=[],seen=new Set();
  while(pending.length){
   const {edge,from,to}=pending.pop();
   oriented.push({...edge.span,reverse:edge.b===from});
   seen.add(edge.span.id);
   for(let i=to.children.length-1;i>=0;i--)pending.push(to.children[i]);
  }
  return [...oriented,...spans.filter(span=>!seen.has(span.id))];
 }
 function keySections(spans,outlet){
  const network=directedRoute(spans,outlet);
  if(!network)return [];
  const {root,feeder}=network;
  const byKey=new Map(),pending=root.children.map(child=>({child,segment:null,branch:false}));
  for(let index=0;index<pending.length;index++){
   const {child,segment,branch}=pending[index],{edge,from,to}=child,code=edge.span.block;
   let part=segment;
   if(code&&(!part||part.code!==code||branch)){
    part={id:edge.span.id,code,branch,start:from.point,end:to.point,ids:[],metres:0};
    if(!byKey.has(code))byKey.set(code,[]);
    byKey.get(code).push(part);
   }
   if(part&&code){
    part.ids.push(edge.span.id);part.end=to.point;part.metres+=edge.span.metres;
   }
   for(const [i,next] of to.children.entries()){
    const diverges=i>0;
    pending.push({child:next,segment:code?part:null,branch:diverges});
   }
  }
  const counts=new Map();
  for(const span of spans)if(span.feeder===feeder&&span.block)counts.set(span.block,(counts.get(span.block)||0)+1);
  return [...byKey].flatMap(([code,segments])=>segments.reduce((n,part)=>n+part.ids.length,0)===counts.get(code)?[{code,segments}]:[]);
 }
 function keyProgress(section,cover){
  return section.segments.map(segment=>{
   const ranges=segment.ids.flatMap(spanId=>remaining(cover?.get(spanId)).map(([start,end])=>({spanId,start,end})));
   return {...segment,closed:!ranges.length,ranges};
  });
 }
 function bounds(intervals){
  return intervals.map(([start,end])=>{
   if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>FULL||start>=end)throw Error('Faixa de cobertura inválida.');
   return [start,end];
  }).sort((a,b)=>a[0]-b[0]);
 }
 function merge(intervals){
  const result=[];
  for(const interval of bounds(intervals)){
   const prior=result.at(-1);
   if(prior&&interval[0]<=prior[1])prior[1]=Math.max(prior[1],interval[1]);
   else result.push(interval);
  }
  return result;
 }
 function remaining(intervals){
  const out=[];let cursor=0;
  for(const [start,end] of merge(intervals||[])){if(cursor<start)out.push([cursor,start]);cursor=end;}
  if(cursor<FULL)out.push([cursor,FULL]);
  return out;
 }
 function coverage(spans,visits,filter=()=>true,baseline=[]){
  const byId=new Map(spans.map(s=>[s.id,s])),bySpan=new Map(),shared=new Map();
  const append=(map,id,range)=>{if(!map.has(id))map.set(id,[]);map.get(id).push(range);};
  // The consolidated baseline already belongs to specific vãos; it must not be copied to parallel circuits again.
  for(const {spanId,start,end} of baseline)if(byId.has(spanId))append(bySpan,spanId,[start,end]);
  for(const visit of visits.filter(filter))for(const {spanId,start,end} of visit.ranges){
   const base=byId.get(spanId);if(!base)continue;
   append(bySpan,spanId,[start,end]);
   for(const peer of base.parallel||[]){
    const range=peer.flip?[FULL-end,FULL-start]:[start,end];
    if(byId.has(peer.id))append(bySpan,peer.id,range);
    else{if(!shared.has(peer.id))shared.set(peer.id,{...peer,ranges:[]});shared.get(peer.id).ranges.push(range);}
   }
  }
  let metres=0,sharedMetres=0;
  for(const [id,items] of bySpan){
   const joined=merge(items);bySpan.set(id,joined);
   metres+=lengthIn(joined,byId.get(id).metres);
  }
  for(const extra of shared.values()){
   extra.ranges=merge(extra.ranges);extra.covered=lengthIn(extra.ranges,extra.metres);
   sharedMetres+=extra.covered;
  }
  return {bySpan,metres,shared,sharedMetres};
 }
 const lengthIn=(intervals,metres)=>intervals.reduce((sum,[a,b])=>sum+(b-a)*metres/FULL,0);
 function dailyCoverage(spans,visits){
  const days=new Map(),seen=new Map(),lengths=new Map(spans.map(s=>[s.id,s.metres]));
  for(const visit of visits){
   if(visit.closeRoute)continue;
   if(!days.has(visit.day))days.set(visit.day,[]);
   days.get(visit.day).push(visit);
  }
  return [...days.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([day,entries])=>{
   const result=coverage(spans,entries);
   let metres=0,sharedMetres=0;
   for(const [id,next,length,extra] of [...[...result.bySpan].map(([id,ranges])=>[id,ranges,lengths.get(id),false]),...[...result.shared].map(([id,peer])=>[id,peer.ranges,peer.metres,true])]){
    const old=seen.get(id)||[],combined=merge([...old,...next]),growth=lengthIn(combined,length)-lengthIn(old,length);
    seen.set(id,combined);
    if(extra)sharedMetres+=growth;else metres+=growth;
   }
   return {day,metres,sharedMetres,track:entries.reduce((n,v)=>n+(v.trackMetres||0),0)};
  });
 }
 function explicitClosure(visits){
  return visits.reduce((first,visit)=>visit.closeRoute&&(!first||visit.endedAt<first.endedAt)?visit:first,null);
 }
 function completion(spans,visits,daily){
  const explicit=explicitClosure(visits);
  if(explicit)return explicit;
  const total=metres(spans);
  let covered=0;
  const full=total>0&&(daily||dailyCoverage(spans,visits)).find(entry=>{
   covered+=entry.metres;
   return covered>=total-Math.max(1e-9,total*1e-12);
  });
  if(!full)return null;
  const reason=visits.find(visit=>visit.day===full.day&&visit.ranges.length&&visit.reason)?.reason;
  return {day:full.day,reason};
 }
 function routeDeadline(parts){
  return schedule(parts[0]?.plan,plannedRouteMetres(parts)).at(-1)?.day||'';
 }
 const finishedLate=(closure,deadline)=>Boolean(deadline&&closure?.day>deadline);
 function routeStatusLines(spans,closure,deadline,staging){
  if(!closure)return mapLines(spans,null,staging);
  const covered=closedCoverage(spans);
  return finishedLate(closure,deadline)?mapLines(spans,null,{historical:covered}):mapLines(spans,covered);
 }
 const closedCoverage=spans=>new Map(spans.map(span=>[span.id,[[0,FULL]]]));
 function routePlan(raw){
  const date=String(raw?.start||''),start=new Date(date+'T12:00:00Z'),metresPerDay=Number(raw?.metresPerDay);
  if(!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(+start)||start.toISOString().slice(0,10)!==date||
   !Number.isFinite(metresPerDay)||metresPerDay<100||metresPerDay>250000)return null;
  return {start:date,metresPerDay:Math.round(metresPerDay),source:raw.source==='history'?'history':'manual'};
 }
 function schedule(plan,metres){
  const out=[];
  if(!plan||!metres)return out;
  const date=new Date(plan.start+'T12:00:00Z');
  for(let remaining=metres,i=0;remaining>.001&&i<3660;i++,date.setUTCDate(date.getUTCDate()+1)){
   if(date.getUTCDay()===6||date.getUTCDay()===0)continue;
   const target=Math.min(remaining,plan.metresPerDay);remaining-=target;
   out.push({day:date.toISOString().slice(0,10),metres:target});
  }
  return out;
 }
 function capacity(routes,visits,assignee){
  const days=new Map();
  for(const group of campaignParts(routes.filter(r=>r.assignee===assignee))){
   const ids=new Set(group.map(r=>r.id));
   for(const entry of dailyCoverage(group.flatMap(r=>r.spans),visits.filter(v=>ids.has(v.routeId))))days.set(entry.day,(days.get(entry.day)||0)+entry.metres+entry.sharedMetres);
  }
  const last=[...days].sort(([a],[b])=>b.localeCompare(a)).slice(0,20).map(([,m])=>m).sort((a,b)=>a-b);
  const middle=last.length>>1,metres=last.length%2?last[middle]:(last[middle-1]+last[middle])/2;
  return {days:last.length,metres:last.length>=3&&metres>=100?Math.round(metres):0};
 }
 function portion(span,start,end){
  if(start===0&&end===FULL)return span.line;
  const cumulative=[0];
  for(let i=1;i<span.line.length;i++)cumulative.push(cumulative[i-1]+distance(span.line[i-1],span.line[i]));
  const total=cumulative.at(-1),a=total*start/FULL,b=total*end/FULL;
  function point(target){
   let i=cumulative.findIndex(value=>value>=target);
   if(i<=0)return span.line[0];
   const width=cumulative[i]-cumulative[i-1],fraction=width?(target-cumulative[i-1])/width:0;
   return span.line[i-1].map((v,axis)=>v+(span.line[i][axis]-v)*fraction);
  }
  return [point(a),...span.line.filter((_,i)=>cumulative[i]>a&&cumulative[i]<b),point(b)];
 }
 function trailMetres(trails){
  return trails.reduce((sum,line)=>sum+line.slice(1).reduce((m,[lat,lon],i)=>m+distance([line[i][1],line[i][0]],[lon,lat]),0),0);
 }
 function phase(zone,section){
  return ({'URBANO:1':1,'URBANO:2':1,'URBANO:3':2,'RURAL:1':3,'RURAL:2':3,'RURAL:3':4})[key(zone)+':'+key(section).replace(/^T/,'').trim()]||0;
 }
 const day=at=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
 return {FULL,DEFAULT_BUFFER,bufferMetres,bufferRings,routeTreeMatcher,spansInsideArea,spanAtPoint,networkTrail,campaignParts,pendingPaths,roadStops,matchedRanges,metres,isInspectionComplete,plannedRouteMetres,mapLines,routeStatusLines,dailyCoverage,explicitClosure,completion,routeDeadline,finishedLate,closedCoverage,routePlan,schedule,capacity,pendingColor,confirmedColor,haloColor,routeMapColors,streetDirections,routeParts,blockCode,outletOrder,lateralKeySpans,keySections,keyProgress,text,key,codes,sections,sectionLabel,identifier,distance,first,last,span,feature,order,merge,remaining,coverage,portion,trailMetres,phase,day};
})();
if(typeof module!=='undefined')module.exports=CampoRoutes;
