(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./route-core.js'):(typeof CampoRoutes!=='undefined'?CampoRoutes:root.CampoRoutes));
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CampoCoverageProjectionCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(Routes){
 'use strict';
 const DAY=/^20\d\d-\d\d-\d\d$/;
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
 // Fonte: SIGORA/Cidade e Polo.xlsx, aba "Cidades x Polos", B4:C25.
 const CITY_POLE=new Map([
  ['Assis Brasil','Brasiléia'],['Brasiléia','Brasiléia'],['Epitaciolândia','Brasiléia'],['Xapuri','Brasiléia'],
  ['Cruzeiro do Sul','Cruzeiro do Sul'],['Feijó','Cruzeiro do Sul'],['Jordão','Cruzeiro do Sul'],['Mâncio Lima','Cruzeiro do Sul'],
  ['Marechal Thaumaturgo','Cruzeiro do Sul'],['Porto Walter','Cruzeiro do Sul'],['Rodrigues Alves','Cruzeiro do Sul'],['Tarauacá','Cruzeiro do Sul'],
  ['Acrelândia','Rio Branco'],['Bujari','Rio Branco'],['Capixaba','Rio Branco'],['Manoel Urbano','Rio Branco'],
  ['Plácido de Castro','Rio Branco'],['Porto Acre','Rio Branco'],['Rio Branco','Rio Branco'],['Santa Rosa do Purus','Rio Branco'],
  ['Sena Madureira','Rio Branco'],['Senador Guiomard','Rio Branco']
 ].map(([city,pole])=>[normalize(city),pole]));
 const poleFor=city=>CITY_POLE.get(normalize(city))||'';
 const routeIsTest=route=>Boolean(route?.homologation)||['HOMOLOGACAO','GESTAO_HOMOLOGACAO'].includes(normalize(route?.returned?.reasonCode));
 const section=(span,route)=>String(span?.section||route?.section||'').replace(/^T/i,'');
 const areaMatches=(value,area)=>!area||normalize(value)===normalize(area)||normalize(value).includes(normalize(area));
 const selectionMatches=(city,municipalities,poles)=>{
  const towns=new Set((municipalities||[]).map(normalize)),hubs=new Set((poles||[]).map(normalize));
  return (!towns.size||[...towns].some(value=>areaMatches(city,value)))&&(!hubs.size||hubs.has(normalize(poleFor(city))));
 };
 function visitHours(visits){
  const days=new Map();
  for(const visit of visits){
   const start=Date.parse(visit.startedAt),end=Date.parse(visit.endedAt),duration=end-start;
   if(!Number.isFinite(start)||!Number.isFinite(end)||duration<60000||duration>16*3600000)continue;
   const day=visit.day||new Date(end).toISOString().slice(0,10);
   if(!days.has(day))days.set(day,[]);
   days.get(day).push([start,end]);
  }
  let milliseconds=0;
  for(const intervals of days.values()){
   intervals.sort((a,b)=>a[0]-b[0]);
   let [start,end]=intervals[0]||[0,0];
   for(const next of intervals.slice(1)){
    if(next[0]<=end)end=Math.max(end,next[1]);
    else{milliseconds+=end-start;[start,end]=next;}
   }
   milliseconds+=end-start;
  }
  return {hours:milliseconds/3600000,days:new Set(days.keys())};
 }
 function inspectorOptions(snapshot={},candidates=[]){
  const options=new Map(),byName=new Map();
  for(const candidate of candidates||[]){
   const id=String(candidate.id||candidate.userId||candidate.email||candidate.name||'');
   if(!id)continue;
   const entry={id,name:candidate.name||candidate.email||id,routes:Number(candidate.routes)||0,inspector:Boolean(candidate.inspector)};
   options.set(id,entry);byName.set(normalize(entry.name),entry);
  }
  for(const route of snapshot.routes||[]){
   if(routeIsTest(route)||!route.assignee)continue;
   const entry=options.get(route.assignee)||byName.get(normalize(route.operator))||{id:route.assignee,name:route.operator||route.assignee,routes:0,inspector:false};
   if(route.operator)entry.name=route.operator;
   entry.routes++;options.set(entry.id,entry);byName.set(normalize(entry.name),entry);
  }
  return [...options.values()].sort((a,b)=>Number(b.inspector)-Number(a.inspector)||b.routes-a.routes||a.name.localeCompare(b.name,'pt-BR'));
 }
 function profiles(snapshot={},selected=[],filters={}){
  const wanted=new Set(selected),sections=new Set((filters.sections||[]).map(String)),years=new Set((filters.years||[]).map(String)),since=filters.since||'',until=filters.until||'';
  const allOptions=inspectorOptions(snapshot,filters.people||[]),wantedNames=new Set(allOptions.filter(option=>wanted.has(option.id)).map(option=>normalize(option.name)));
  const routes=(snapshot.routes||[]).filter(route=>!routeIsTest(route)&&(wanted.has(route.assignee)||wantedNames.has(normalize(route.operator))));
  return allOptions.filter(option=>wanted.has(option.id)).map(option=>{
   const own=routes.filter(route=>route.assignee===option.id||normalize(route.operator)===normalize(option.name)),routeIds=new Set(),spanMap=new Map();
   for(const route of own){
    for(const span of route.spans||[]){
     if(sections.size&&!sections.has(section(span,route)))continue;
     if(filters.areaOnly&&!selectionMatches(span.locality||route.locality,filters.municipalities,filters.poles))continue;
     spanMap.set(span.id,span);routeIds.add(route.id);
    }
   }
   const spanIds=new Set(spanMap.keys());
   const visits=(snapshot.visits||[]).filter(visit=>routeIds.has(visit.routeId)).map(visit=>({...visit,ranges:(visit.ranges||[]).filter(range=>spanIds.has(range.spanId))})).filter(visit=>visit.ranges.length&&(!years.size||years.has(String(visit.day||'').slice(0,4)))&&(!since||visit.day>=since)&&(!until||visit.day<=until));
   const daily=Routes.dailyCoverage([...spanMap.values()],visits).filter(row=>(!since||row.day>=since)&&(!until||row.day<=until));
   const timing=visitHours(visits),workDays=new Set([...daily.filter(row=>row.metres+row.sharedMetres>0).map(row=>row.day),...timing.days]);
   const metres=daily.reduce((sum,row)=>sum+row.metres+row.sharedMetres,0),days=workDays.size;
   return {id:option.id,name:option.name,metres,km:metres/1000,days,hours:timing.hours,meanDaily:days?metres/1000/days:0,kmPerHour:timing.hours?metres/1000/timing.hours:0,firstDay:daily[0]?.day||'',lastDay:daily.at(-1)?.day||'',visits:visits.length};
  });
 }
 function poles(coverage=[]){return [...new Set(coverage.map(row=>poleFor(row.municipality)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));}
 function municipalities(coverage=[],selectedPoles=[]){return [...new Map(coverage.filter(row=>!selectedPoles.length||selectedPoles.map(normalize).includes(normalize(poleFor(row.municipality)))).map(row=>row.municipality).filter(Boolean).map(value=>[normalize(value),value])).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'));}
 function years(snapshot={}){return [...new Set((snapshot.visits||[]).map(visit=>String(visit.day||'').slice(0,4)).filter(value=>/^20\d\d$/.test(value)))].sort((a,b)=>b.localeCompare(a));}
 function network(coverage=[],area='',sections=['1','2']){
  const filters=typeof area==='string'?{municipalities:area?[area]:[],poles:[]}:{municipalities:area?.municipalities||[],poles:area?.poles||[]};
  const wanted=new Set(sections.map(String)),rows=new Map([...wanted].map(value=>[value,{section:value,total:0,done:0,pending:0,spans:0}]));
  for(const group of coverage){
   if(!wanted.has(String(group.section))||!selectionMatches(group.municipality,filters.municipalities,filters.poles))continue;
   const row=rows.get(String(group.section)),total=Math.max(0,Number(group.total)||0),done=Math.min(total,Math.max(0,Number(group.done)||0));
   row.total+=total;row.done+=done;row.spans+=Number(group.spans)||0;
  }
  for(const row of rows.values())row.pending=Math.max(0,row.total-row.done);
  return [...rows.values()].sort((a,b)=>a.section.localeCompare(b.section,undefined,{numeric:true}));
 }
 function workday(date,daysPerWeek){const day=date.getUTCDay();return daysPerWeek>=7||daysPerWeek===6&&day!==0||daysPerWeek<=5&&day!==0&&day!==6;}
 function finishDate(start,workDays,daysPerWeek=5){
  if(!DAY.test(start)||!Number.isFinite(workDays)||workDays<=0)return null;
  const date=new Date(start+'T12:00:00Z');let left=Math.ceil(workDays),guard=0;
  while(left>0&&guard++<20000){if(workday(date,daysPerWeek))left--;if(left>0)date.setUTCDate(date.getUTCDate()+1);}
  return left?null:date.toISOString().slice(0,10);
 }
 function estimate(networkRows,people,{mode='daily',hoursPerDay=8,target='remaining',start,daysPerWeek=5}={}){
  const valid=people.filter(person=>mode==='hourly'?person.kmPerHour>0:person.meanDaily>0);
  const capacity=valid.reduce((sum,person)=>sum+(mode==='hourly'?person.kmPerHour*hoursPerDay:person.meanDaily),0);
  const rows=networkRows.map(row=>{
   const km=(target==='total'?row.total:row.pending)/1000,days=capacity?km/capacity:null;
   return {...row,targetKm:km,days,endDate:days===null?null:finishDate(start,days,daysPerWeek)};
  });
  const targetKm=rows.reduce((sum,row)=>sum+row.targetKm,0),days=capacity?targetKm/capacity:null;
  return {capacity,meanIndividual:valid.length?capacity/valid.length:0,people:valid.length,targetKm,days,endDate:days===null?null:finishDate(start,days,daysPerWeek),rows};
 }
 return {normalize,poleFor,routeIsTest,visitHours,inspectorOptions,profiles,poles,municipalities,years,network,finishDate,estimate};
});
