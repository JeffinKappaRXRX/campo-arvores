'use strict';
const CampoVeraProgress=(()=>{
 const FULL=10000;
 const targets=[[2026,269000],[2027,368600],[2028,368600]];
 const dayPattern=/^(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
 const upper=value=>String(value||'').trim().toUpperCase();
 const key=(feeder,block)=>feeder+' / '+block;
 function combineOrders(history,sgm){
  const byId=new Map((history.orders||[]).map(order=>[order.id,order]));
  for(const order of sgm.orders||[]){
   const old=byId.get(order.id);
   byId.set(order.id,old?{...order,inspector:order.inspector||old.inspector,team:order.team||old.team}:order);
  }
  return [...byId.values()];
 }
 function ledger(history={},sgm={},snapshot={},manual=[]){
  const meta=new Map(),events=[];
  function add(row,source,canonical=true,start=0,end=FULL){
   const [day,rawId,metres,feeder,block,section,zone,order]=row;
   const id=String(rawId??'').trim();
   if(!dayPattern.test(day)||!id||!(metres>0)||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>FULL||start>=end)return;
   if(!meta.has(id)||canonical)meta.set(id,{metres,feeder:upper(feeder),block:upper(block),section:String(section||''),zone:upper(zone)});
   events.push({day,id,source,start,end,order});
  }
  for(const row of history.coverage||[])add(row,'VERA');
  for(const row of sgm.coverage||[])add(row,'SGM');
  const routes=new Map((snapshot.routes||[]).filter(route=>!route.homologation&&!route.deletedAt&&
   !['homologacao','gestao_homologacao'].includes(route.returned?.reasonCode)).map(route=>[route.id,new Map(route.spans.map(span=>[span.id,span]))]));
  const routeSpans=new Map();
  for(const spans of routes.values())for(const [id,span] of spans)routeSpans.set(id,span);
  for(const visit of snapshot.visits||[]){
   const spans=routes.get(visit.routeId);
   if(!spans)continue;
   for(const {spanId,start,end} of visit.ranges||[]){
    const span=spans.get(spanId);
    if(!span)continue;
    add([visit.day,spanId,span.metres,span.feeder,span.block,span.section,span.zone],'ARBORA',false,start,end);
    for(const peer of span.parallel||[]){
     const related=routeSpans.get(peer.id)||meta.get(String(peer.id))||peer;
     const a=peer.flip?FULL-end:start,b=peer.flip?FULL-start:end;
     add([visit.day,peer.id,related.metres,related.feeder,related.block,related.section,related.zone],'ARBORA',false,a,b);
    }
   }
  }
  events.sort((a,b)=>a.day.localeCompare(b.day)||Number(b.source==='VERA')-Number(a.source==='VERA'));
  const routesOnly=events.filter(event=>event.source==='ARBORA');
  const credited=credit(events,meta);
  if(manual.length){
   for(const record of manual)for(const [id,start,end] of record.ranges)
    events.push({day:record.day,id,start,end,source:'Confirmação manual',order:record.id});
   events.sort((a,b)=>a.day.localeCompare(b.day));
  }
  const closures=new Map((snapshot.visits||[]).filter(visit=>visit.closeRoute&&dayPattern.test(visit.day))
   .map(visit=>[visit.routeId,visit.day]));
  const closed=[];
  if(closures.size)for(const parts of CampoRoutes.campaignParts((snapshot.routes||[]).filter(route=>routes.has(route.id)))){
   const day=closures.get(parts[0].id);
   if(day)closed.push({day,ids:parts.flatMap(route=>route.spans.map(span=>span.id))});
  }
  return {credited,routesOnly:credit(routesOnly,meta),events,closed,trees:history.trees||[],orders:combineOrders(history,sgm)};
 }
 function credit(events,meta){
  const ranges=new Map(),credited=[];
  for(const event of events){
   const scope=(event.day<'2026'?'historic':'plan')+'|'+event.id;
   const old=ranges.get(scope)||[];
   const merged=CampoRoutes.merge([...old,[event.start,event.end]]);
   const sum=items=>items.reduce((n,[a,b])=>n+b-a,0);
   const length=sum(merged)-sum(old);
   if(length<=0)continue;
   ranges.set(scope,merged);
   const span=meta.get(event.id);
   credited.push({...event,...span,metres:span.metres*length/FULL});
  }
  return credited;
 }
 function select(data,options){
  const {period,field,feeder='',section='',zone=''}=options;
  const year=period.slice(0,4),month=period.slice(0,7);
  const matches=(f,s,z)=>(!feeder||f===feeder)&&(!section||(section==='12'?['1','2'].includes(s):s===section))&&(!zone||z===zone);
  const bucket=day=>field==='day'?(day.startsWith(month)?day:''):(day.startsWith(year)?day.slice(0,7):'');
  const rows=new Map();
  const get=when=>{
   if(!rows.has(when))rows.set(when,{when,metres:0,trees:0,spans:new Set(),keys:new Set(),sources:new Map()});
   return rows.get(when);
  };
  const feeders=new Map();
  for(const row of data.credited){
   const when=bucket(row.day);
   if(!when||!matches(row.feeder,row.section,row.zone))continue;
   const entry=get(when);
   entry.metres+=row.metres;
   entry.spans.add(row.id);
   if(row.block)entry.keys.add(key(row.feeder,row.block));
   entry.sources.set(row.source,(entry.sources.get(row.source)||0)+row.metres);
   const label=row.feeder||'Sem alimentador';
   if(!feeders.has(label))feeders.set(label,{feeder:label,metres:0,routeMetres:0,spans:new Set(),keys:new Set()});
   const item=feeders.get(label);
   item.metres+=row.metres;item.spans.add(row.id);
   if(row.block)item.keys.add(row.block);
  }
  let routeMetres=0,netRouteMetres=0;
  for(const row of rows.values())netRouteMetres+=row.sources.get('ARBORA')||0;
  for(const row of data.routesOnly){
   if(!bucket(row.day)||!matches(row.feeder,row.section,row.zone))continue;
   const label=row.feeder||'Sem alimentador';
   if(!feeders.has(label))feeders.set(label,{feeder:label,metres:0,routeMetres:0,spans:new Set(),keys:new Set()});
   feeders.get(label).routeMetres+=row.metres;
   routeMetres+=row.metres;
  }
  for(const [day,f,s,z,count] of data.trees){
   const when=bucket(day);
   if(when&&matches(f,s,z))get(when).trees+=count;
  }
  let metres=0,trees=0;
  const periods=[...rows.values()].sort((a,b)=>a.when.localeCompare(b.when)).map(row=>{
   metres+=row.metres;trees+=row.trees;
   return {...row,accumulated:metres,accumulatedTrees:trees};
  });
  const orders=data.orders.filter(order=>(!feeder||order.feeder===feeder)&&(order.status==='pendente'||bucket(order.day)));
  return {periods,feeders:[...feeders.values()].sort((a,b)=>b.metres-a.metres),metres,routeMetres,netRouteMetres,trees,orders};
 }
 function annual(data,asOf){
  let available=0,earlier=0,plan=0;
  const byYear=new Map();
  for(const row of data.credited){
   if(row.day>asOf||!['1','2','3'].includes(row.section))continue;
   const year=Number(row.day.slice(0,4));
   if(year<2026)continue;
   if(!byYear.has(year))byYear.set(year,{total:0,eligible2026:0});
   const sum=byYear.get(year);
   sum.total+=row.metres;
   if(['1','2'].includes(row.section))sum.eligible2026+=row.metres;
  }
  return targets.map(([year,target])=>{
   const sums=byYear.get(year)||{total:0,eligible2026:0};
   const realised=year===2026?sums.eligible2026:sums.total;
   const advance=Math.min(target,available);
   const credited=Math.min(target,available+realised);
   available+=sums.total-credited;
   earlier+=sums.total;plan+=target;
   return {year,target,realised,advance,pending:target-credited,carry:available,cumulativeMetres:earlier,cumulativeTarget:plan};
  });
 }
 function parkCatalogue(catalogue){
  const {ids,metres,groupIds,groups}=catalogue;
  const totals=groups.map(([feeder,section,block='',zone='',municipality=''])=>({feeder,section,block,zone,municipality,total:0,spans:0}));
  for(let i=0;i<ids.length;i++){
   const group=totals[groupIds[i]];
   group.total+=metres[i];
   group.spans++;
  }
  return {ids,metres,groupIds,totals,territorial:catalogue.version===2};
 }
 function rangesAt(events,asOf){
  const ranges=new Map();
  for(const event of events){
   if(event.day>asOf)break;
   if(!ranges.has(event.id))ranges.set(event.id,[]);
   ranges.get(event.id).push([event.start,event.end]);
  }
  for(const [id,visits] of ranges)ranges.set(id,CampoRoutes.merge(visits));
  return ranges;
 }
 function parkSpanIndex(ids,id){
  let low=0,high=ids.length;
  while(low<high){
   const mid=Math.floor((low+high)/2);
   if(ids[mid]<id)low=mid+1;
   else high=mid;
  }
  return ids[low]===id?low:-1;
 }
 function parkCoverage(data,catalogue,asOf,withSources=false,ranges=rangesAt(data.events,asOf)){
  const {ids,metres,groupIds,totals}=catalogue;
  const coverage=totals.map(group=>({...group,done:0,complete:0,partial:0}));
  for(const [id,visits] of ranges){
   const index=parkSpanIndex(ids,id);
   if(index===-1)continue;
   const length=visits.reduce((sum,[start,end])=>sum+end-start,0);
   const group=coverage[groupIds[index]];
   group.done+=metres[index]*length/FULL;
   if(length===FULL)group.complete++;
   else group.partial++;
  }
  if(withSources)for(const event of data.events){
   if(event.day>asOf)break;
   const index=parkSpanIndex(ids,event.id);
   if(index===-1)continue;
   const group=coverage[groupIds[index]];
   const source=event.source==='VERA'?'VERA '+event.day.slice(0,4):event.source;
   (group.sources??=new Set()).add(source);
   group.lastInspection=event.day;
  }
  return coverage;
 }
 const priority=group=>group.section==='1'||group.section==='2';
 const pactuado=group=>priority(group)||group.section==='3'&&group.zone==='URBANO';
 function planningCoverage(data,catalogue,asOf,withSources=false){
  const measured=rangesAt(data.events,asOf),ranges=new Map(measured),full=[[0,FULL]];
  if(!catalogue){
   for(const {day,ids} of data.closed||[])if(day<=asOf)for(const id of ids)ranges.set(id,full);
   return {ranges};
  }
  const {ids,metres,groupIds}=catalogue;
  const coverage=parkCoverage(data,catalogue,asOf,withSources,measured);
  const qualified=new Set();
  function completeSpan(id,index,closureDay=''){
   const old=ranges.get(id);
   if(old===full)return;
   const actual=(old||[]).reduce((sum,[start,end])=>sum+end-start,0);
   ranges.set(id,full);
   if(index===-1||actual===FULL)return;
   const group=coverage[groupIds[index]];
   group.done+=metres[index]*(FULL-actual)/FULL;
   group.complete++;
   if(actual)group.partial--;
   if(withSources&&closureDay){
    (group.sources??=new Set()).add('ARBORA · rota encerrada');
    if(!group.lastInspection||closureDay>group.lastInspection)group.lastInspection=closureDay;
   }
  }
  for(const row of coverage)row.measured=row.done;
  for(const {day,ids:closedIds} of data.closed||[])if(day<=asOf)
   for(const id of closedIds)completeSpan(id,parkSpanIndex(ids,id),day);
  for(const row of coverage)row.confirmed=row.done;
  const aggregates=[new Map(),new Map(),new Map()];
  for(const [index,row] of coverage.entries()){
   if(!row.feeder)continue;
   const keys=[JSON.stringify([row.feeder])];
   if(row.block)keys.push(JSON.stringify([row.feeder,row.block]));
   const scopeCount=priority(row)?3:pactuado(row)?2:1;
   for(let scope=0;scope<scopeCount;scope++)for(const key of keys){
    const groups=aggregates[scope];
    if(!groups.has(key))groups.set(key,{done:0,total:0,groups:[]});
    const total=groups.get(key);
    total.done+=row.confirmed;total.total+=row.total;total.groups.push(index);
   }
  }
  for(const groups of aggregates)for(const row of groups.values())if(CampoRoutes.isInspectionComplete(row.done,row.total))
   for(const index of row.groups)qualified.add(index);
  for(let i=0;i<ids.length;i++)if(qualified.has(groupIds[i]))completeSpan(ids[i],i);
  return {coverage,ranges};
 }
 const scopes={
  opportunity:pactuado,
  urban:group=>group.zone==='URBANO',
  rural:group=>group.zone==='RURAL',
  all:()=>true
 };
 function opportunities(coverage,{scope='opportunity',feeder='',municipality='',block='',section='',query=''}={}){
  const total={total:0,done:0,measured:0,spans:0,complete:0},keys=new Map(),cities=new Map(),sections=new Map();
  const groupIds=new Set(),eligible=scopes[scope]||scopes.opportunity,q=upper(query);
  const aggregate=(map,id,base,group)=>{
   if(!map.has(id))map.set(id,{...base,total:0,done:0,measured:0,spans:0,complete:0});
   add(map.get(id),group);
  };
  const add=(to,from)=>{
   for(const k of ['total','done','spans','complete'])to[k]+=from[k];
   to.measured+=from.measured??from.done;
  };
  const report=group=>{
   const done=group.spans===group.complete?group.total:Math.min(group.done,group.total);
   return {...group,done,pending:Math.max(0,group.total-done),progress:group.total?done/group.total:null};
  };
  coverage.forEach((group,index)=>{
   const {feeder:f,municipality:m,block:b,section:s,zone:z}=group;
   if(!eligible(group)||feeder&&f!==feeder||municipality&&m!==municipality||block&&b!==block||
    section&&(section==='12'?!['1','2'].includes(s):s!==section)||q&&![f,m,b].some(v=>v.includes(q)))return;
   add(total,group);
   aggregate(sections,s==='3'?['3',z].join(' '):s,{section:s,zone:s==='3'?z:''},group);
   aggregate(cities,m,{municipality:m},group);
   const id=JSON.stringify([f,b]);
   if(!keys.has(id))keys.set(id,{id,municipalities:new Set(),feeder:f,block:b,total:0,done:0,measured:0,spans:0,complete:0,groups:new Set()});
   const item=keys.get(id);
   if(m)item.municipalities.add(m);
   add(item,group);item.groups.add(index);groupIds.add(index);
  });
  const sorted=map=>[...map.values()].map(report).sort((a,b)=>b.pending-a.pending);
  return {total:report(total),sections:sorted(sections),municipalities:sorted(cities),keys:sorted(keys),groupIds};
 }
 function pendingSpans(catalogue,groups,ranges){
  const pending=new Map();
  catalogue.ids.forEach((id,i)=>{
   if(!groups.has(catalogue.groupIds[i]))return;
   const covered=ranges.get(id)||[];
   if(!(covered.length===1&&covered[0][0]===0&&covered[0][1]===FULL))pending.set(id,covered);
  });
  return pending;
 }
 function pruningPostId(value){
  const digits=String(value??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'');
  return /^\d{1,20}$/.test(digits)?digits.replace(/^0+/,''):'';
 }
 function pruningComparison(post,expected,trees,complete){
  const mapped=post&&trees!==null?trees.get(post)||0:null;
  return {
   mapped,
   pointMapped:mapped>0?true:mapped===0&&complete?false:null,
   difference:mapped>0&&complete&&expected!==null?Math.max(0,expected-mapped):null
  };
 }
 function parkReport(coverage,feeder=''){
  const keys=['1','2','3',''];
  const empty=section=>({section,total:0,done:0,measured:0,spans:0,complete:0,partial:0});
  const sections=new Map(keys.map(section=>[section,empty(section)])),total=empty('total');
  for(const group of coverage){
   if(feeder&&group.feeder!==feeder)continue;
   const section=sections.get(group.section);
   for(const metric of ['total','done','spans','complete','partial']){
    section[metric]+=group[metric];
    total[metric]+=group[metric];
   }
   section.measured+=group.measured??group.done;
   total.measured+=group.measured??group.done;
  }
  return [...sections.values(),total].map(group=>{
   const done=group.complete===group.spans?group.total:Math.min(group.done,group.total);
   return {...group,done,pending:Math.max(0,group.total-done),progress:group.total?done/group.total:null};
  });
 }
 return {ledger,select,annual,parkCatalogue,parkCoverage,planningCoverage,parkReport,parkSpanIndex,pactuado,opportunities,pendingSpans,rangesAt,pruningPostId,pruningComparison,targets};
})();
if(typeof module!=='undefined')module.exports=CampoVeraProgress;
