'use strict';
(function(root){
 // A small in-memory index. The original lists remain available to search, exports and totals.
 function points(records,{ordered=false}={}){
  const cells=new Map(),valid=[],size=.02;
  for(const record of records){
   if(record.lat==null||record.lon==null||record.lat===''||record.lon==='')continue;
   const lat=Number(record.lat),lon=Number(record.lon);
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
   const entry={record,lat,lon,order:valid.length},key=Math.floor(lat/size)+':'+Math.floor(lon/size);
   if(!cells.has(key))cells.set(key,[]);
   cells.get(key).push(entry);valid.push(entry);
  }
  return bounds=>{
   const south=bounds.getSouth(),north=bounds.getNorth(),west=bounds.getWest(),east=bounds.getEast();
   const bottom=Math.floor(south/size),top=Math.floor(north/size),left=Math.floor(west/size),right=Math.floor(east/size);
   const result=[],inside=e=>e.lat>=south&&e.lat<=north&&e.lon>=west&&e.lon<=east;
   if((top-bottom+1)*(right-left+1)>cells.size*2){
    for(const entry of valid)if(inside(entry))result.push(entry);
   }else{
    for(let y=bottom;y<=top;y++)for(let x=left;x<=right;x++)for(const entry of cells.get(y+':'+x)||[])if(inside(entry))result.push(entry);
    if(ordered)result.sort((a,b)=>a.order-b.order);
   }
   return result.map(entry=>entry.record);
  };
 }

 // Keep the markers in the overlapping area and build new ones in small batches.
 function markers(group,create,{batch=80,same=(a,b)=>a===b}={}){
  const drawn=new Map();
  let frame=0;
  function clear(){
   if(frame)cancelAnimationFrame(frame);
   frame=0;group.clearLayers();drawn.clear();
  }
  function update(items){
   if(frame)cancelAnimationFrame(frame);
   frame=0;
   for(const [key,entry] of drawn){
    if(items.has(key)&&same(items.get(key),entry.value))continue;
    group.removeLayer(entry.marker);drawn.delete(key);
   }
   const pending=[];
   for(const [key,value] of items)if(!drawn.has(key))pending.push([key,value]);
   let cursor=0;
   function draw(){
    const end=Math.min(cursor+batch,pending.length);
    for(;cursor<end;cursor++){
     const [key,value]=pending[cursor],marker=create(value).addTo(group);
     drawn.set(key,{value,marker});
    }
    frame=cursor<pending.length?requestAnimationFrame(draw):0;
   }
   if(pending.length)frame=requestAnimationFrame(draw);
  }
  return {update,clear};
 }
 root.CampoMapViewport={points,markers};
 if(typeof module!=='undefined')module.exports={points,markers};
})(globalThis);
