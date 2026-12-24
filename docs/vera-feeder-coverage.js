'use strict';
const CampoVeraFeederCoverage=(()=>{
 const upper=value=>String(value||'').trim().toUpperCase();
 const completeForPlanning=row=>row.total>0&&(row.complete===row.spans||CampoRoutes.isInspectionComplete(row.confirmed??row.measured??row.done,row.total));
 function feederReport(coverage,{feeder='',section='',perimeter='',block='',conjunto='',status='',reference=null,eligible=()=>true}={}){
  const groups=new Map(),availableKeys=new Set(),availableSets=new Set();
  const metrics=()=>({total:0,done:0,measured:0,confirmed:0,spans:0,complete:0,sources:new Set(),lastInspection:''});
  const add=(target,row)=>{
   for(const field of ['total','done','spans','complete'])target[field]+=row[field];
   target.measured+=row.measured??row.done;
   target.confirmed+=row.confirmed??row.measured??row.done;
   for(const source of row.sources||[])target.sources.add(source);
   if(row.lastInspection>target.lastInspection)target.lastInspection=row.lastInspection;
  };
  const format=(row,complete=false)=>{
   const done=complete||row.spans===row.complete?row.total:Math.min(row.done,row.total);
   return {...row,done,complete:complete?row.spans:row.complete,pending:Math.max(0,row.total-done),
    progress:row.total?done/row.total:null,sources:[...row.sources].sort()};
  };
  const requiredKey=upper(block);
  for(const [index,row] of coverage.entries()){
   if(!eligible(row)||!row.feeder||feeder&&row.feeder!==feeder||perimeter&&row.zone!==perimeter||
    section&&(section==='12'?!['1','2'].includes(row.section):row.section!==section))continue;
   const electricalSet=reference?.(row)||'';
   if(!requiredKey||row.block===requiredKey){
    if(electricalSet)availableSets.add(electricalSet);
   }
   if(conjunto&&(conjunto==='unassigned'?electricalSet:electricalSet!==conjunto))continue;
   if(row.block)availableKeys.add(row.block);
   if(requiredKey&&row.block!==requiredKey)continue;
   if(!groups.has(row.feeder))groups.set(row.feeder,{feeder:row.feeder,...metrics(),keys:new Map()});
   const group=groups.get(row.feeder);
   add(group,row);
   if(!group.keys.has(row.block))group.keys.set(row.block,{block:row.block,groups:[],...metrics()});
   const detail=group.keys.get(row.block);
   detail.groups.push(index);
   add(detail,row);
  }
  const ordered=values=>[...values].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
  const total=metrics(),feeders=[];
  let complete=0,pending=0,completeKeys=0,pendingKeys=0;
  for(const name of ordered(groups.keys())){
   const group=groups.get(name),isComplete=completeForPlanning(group),item=format(group,isComplete);
   if(isComplete)complete++;else pending++;
   if(status==='complete'&&!isComplete||status==='pending'&&isComplete||
    status==='partial'&&(isComplete||item.done===0)||status==='uninspected'&&item.done>0)continue;
   add(total,item);
   const keys=ordered(item.keys.keys()).map(block=>{
    const row=item.keys.get(block);
    return format(row,isComplete||completeForPlanning(row));
   });
   for(const key of keys){
    if(!key.block)continue;
    if(key.pending===0)completeKeys++;else pendingKeys++;
   }
   feeders.push({...item,keys,groups:new Set(keys.flatMap(key=>key.groups))});
  }
  return {feeders,total:format(total),complete,pending,completeKeys,pendingKeys,keys:ordered(availableKeys),conjuntos:ordered(availableSets)};
 }
 const treeKey=(feeder,block)=>JSON.stringify([upper(feeder),upper(block)]);
 function treeKeyCounts(trees,park,spanIndex){
  const counts=new Map();
  for(const tree of trees){
   const feeder=upper(tree.alimentador);
   if(!feeder)continue;
   const group=park.totals[park.groupIds[spanIndex(park.ids,String(tree.vao??'').trim())]];
   const block=park.territorial&&group?.feeder===feeder?group.block:
    tree.raw?.key||tree.chave;
   const id=treeKey(feeder,block);
   counts.set(id,(counts.get(id)||0)+1);
  }
  return counts;
 }
 function electricalSetReference(rows,names,indexReferences){
  const byFeeder=new Map();
  for(const row of rows){
   const feeder=upper(row.alim);
   if(!byFeeder.has(feeder))byFeeder.set(feeder,[]);
   byFeeder.get(feeder).push(row);
  }
  for(const [feeder,items] of byFeeder)byFeeder.set(feeder,indexReferences(items,names));
  return row=>{
   const reference=byFeeder.get(upper(row.feeder));
   if(!reference)return '';
   return row.block?reference.key(row.block):reference.feeder(row.feeder);
  };
 }
 return {feederReport,electricalSetReference,completeForPlanning,treeKey,treeKeyCounts};
})();
if(typeof module!=='undefined')module.exports=CampoVeraFeederCoverage;
