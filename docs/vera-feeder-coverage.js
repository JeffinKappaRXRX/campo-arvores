'use strict';
const CampoVeraFeederCoverage=(()=>{
 const upper=value=>String(value||'').trim().toUpperCase();
 function feederReport(coverage,{feeder='',section='',perimeter='',block='',conjunto='',status='',reference=null}={}){
  const groups=new Map(),availableKeys=new Set(),availableSets=new Set();
  const metrics=()=>({total:0,done:0,spans:0,complete:0});
  const add=(target,row)=>{for(const field of ['total','done','spans','complete'])target[field]+=row[field];};
  const format=row=>{
   const done=row.spans===row.complete?row.total:Math.min(row.done,row.total);
   return {...row,done,pending:Math.max(0,row.total-done),progress:row.total?done/row.total:null};
  };
  const requiredKey=upper(block);
  for(const row of coverage){
   if(!row.feeder||feeder&&row.feeder!==feeder||perimeter&&row.zone!==perimeter||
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
   if(!group.keys.has(row.block))group.keys.set(row.block,{block:row.block,...metrics()});
   add(group.keys.get(row.block),row);
  }
  const ordered=values=>[...values].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
  const total=metrics(),feeders=[];
  let complete=0,pending=0;
  for(const name of ordered(groups.keys())){
   const item=format(groups.get(name)),isComplete=item.pending===0;
   if(isComplete)complete++;else pending++;
   if(status==='complete'&&!isComplete||status==='pending'&&isComplete)continue;
   add(total,item);
   feeders.push({...item,keys:ordered(item.keys.keys()).map(block=>format(item.keys.get(block)))});
  }
  return {feeders,total:format(total),complete,pending,keys:ordered(availableKeys),conjuntos:ordered(availableSets)};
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
 return {feederReport,electricalSetReference};
})();
if(typeof module!=='undefined')module.exports=CampoVeraFeederCoverage;
