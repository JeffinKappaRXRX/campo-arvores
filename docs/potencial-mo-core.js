// Potencial dos pontos MO PODA ainda não mapeados no VERA e plano dos motoqueiros (cálculo puro, sem DOM).
// Um ponto = um poste de referência das OS de poda. Enquanto o VERA/ÁRBORA não cadastra árvore nesse poste,
// o MO (maior QTD PODA informada por OS) conta como potencial. Quando aparece cadastro, o ponto sai do potencial.
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./coverage-projection-core.js'):root.CampoCoverageProjectionCore);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CampoPotencialMO=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(Coverage){
 'use strict';
 const DAY=/^20\d\d-\d\d-\d\d$/;
 const upper=value=>String(value??'').trim().toUpperCase();
 // Tabela de uso mútuo (US por item); o valor da US é editável na tela.
 const ITENS=[
  {id:'levantamento',nome:'Levantamento de uso mútuo por poste',us:0.53},
  {id:'relatorio',nome:'Relatório para regularização de uso mútuo por poste',us:0.67},
  {id:'fiscalizacao',nome:'Fiscalização de projetos de uso mútuo por ponto',us:0.31},
  {id:'regularizacao',nome:'Regularização de uso mútuo por poste',us:5.07}
 ];
 const VALOR_US=81.15;
 function postId(value){
  const digits=String(value??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'');
  return /^\d{1,20}$/.test(digits)?digits.replace(/^0+/,''):'';
 }
 // Município de cada (alimentador, chave) pelo cadastro de vãos: fica o município com mais metros de rede.
 function blockMunicipalities(totals=[]){
  // Chave: município com mais rede na chave. Alimentador (reserva para chave fora do cadastro): município com mais rede no alimentador.
  const best=new Map(),feeders=new Map();
  for(const row of totals){
   if(!row.municipality)continue;
   if(row.block){
    const key=upper(row.feeder)+'\n'+upper(row.block),old=best.get(key);
    if(!old||row.total>old.total)best.set(key,{municipality:row.municipality,total:row.total});
   }
   const feeder=upper(row.feeder);
   if(!feeders.has(feeder))feeders.set(feeder,new Map());
   const towns=feeders.get(feeder);towns.set(row.municipality,(towns.get(row.municipality)||0)+row.total);
  }
  const out=new Map([...best].map(([key,value])=>[key,value.municipality]));
  for(const [feeder,towns] of feeders)out.set(feeder+'\n*',[...towns].sort((a,b)=>b[1]-a[1])[0][0]);
  return out;
 }
 // rows: [sourceId, alimentador, chave, trecho, zona, situação, quantidade, dia, lat, lon, OS]
 // answers (opcional): Map poste → última resposta do campo {answer:'existe'|'nao_existe'|'nao_verificado',trees}.
 function points(rows=[],trees=null,complete=false,municipalities=new Map(),answers=null){
  const groups=new Map();
  for(const row of rows){
   const [sourceId,feeder,block,section,zone,status,quantity,day,lat,lon,order]=row;
   const post=postId(sourceId),id=post?'226-'+post:String(sourceId??'').trim();
   if(!id)continue;
   if(!groups.has(id))groups.set(id,{id,post,feeder:upper(feeder),block:upper(block),section:String(section??''),zone:upper(zone),
    lat:Number.isFinite(lat)?lat:null,lon:Number.isFinite(lon)?lon:null,expected:null,orders:new Map(),pending:false,lastDay:''});
   const point=groups.get(id);
   if(point.lat===null&&Number.isFinite(lat))Object.assign(point,{lat,lon});
   if(Number.isFinite(quantity)&&quantity>0)point.expected=Math.max(point.expected??0,quantity);
   if(status==='pendente')point.pending=true;
   if(DAY.test(day||'')&&day>point.lastDay)point.lastDay=day;
   const before=point.orders.get(order);
   if(!before||String(day)>String(before.day))point.orders.set(order,{order,day,quantity,status});
  }
  const out=[];
  for(const point of groups.values()){
   const mapped=point.post&&trees?trees.get(point.post)||0:null;
   const answer=point.post&&answers?answers.get(point.post)||null:null;
   // Mapeado = tem árvore cadastrada no poste, ou o campo confirmou que existe (aguardando cadastro), ou confirmou que não existe mais.
   const state=!point.post?'sem_id':mapped>0||answer?.answer==='existe'||answer?.answer==='nao_existe'?'mapeado':mapped===0&&complete?'a_mapear':'verificar';
   const municipality=municipalities.get(point.feeder+'\n'+point.block)||municipalities.get(point.feeder+'\n*')||'';
   out.push({...point,mapped,state,answer,municipality,pole:municipality&&Coverage?Coverage.poleFor(municipality):'',mo:point.expected??1});
  }
  return out;
 }
 function filter(list,{poles=[],municipalities=[],zone='',sections=[],os=''}={}){
  const P=new Set(poles.map(upper)),M=new Set(municipalities.map(upper)),S=new Set(sections.map(String));
  return list.filter(point=>(!P.size||P.has(upper(point.pole)))&&(!M.size||M.has(upper(point.municipality)))&&
   (!zone||point.zone===zone)&&(!S.size||S.has(point.section))&&(!os||os==='pendente'&&point.pending||os==='executada'&&!point.pending));
 }
 function workdays(start,end,perWeek=5){
  if(!DAY.test(start||'')||!DAY.test(end||'')||end<start)return 0;
  const date=new Date(start+'T12:00:00Z'),last=new Date(end+'T12:00:00Z');let count=0,guard=0;
  while(date<=last&&guard++<3000){const day=date.getUTCDay();if(perWeek>=7||perWeek===6&&day!==0||perWeek<=5&&day!==0&&day!==6)count++;date.setUTCDate(date.getUTCDate()+1);}
  return count;
 }
 function months(start,end){
  if(!DAY.test(start||'')||!DAY.test(end||'')||end<start)return 0;
  const a=new Date(start+'T12:00:00Z'),b=new Date(end+'T12:00:00Z');b.setUTCDate(b.getUTCDate()+1);
  return Math.round(((b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth()+(b.getUTCDate()-a.getUTCDate())/30)*100)/100;
 }
 // Ritmo real: postes distintos com cadastro por dia trabalhado, por pessoa (registros do campo: actor, pole, createdAt).
 function rhythm(records=[],actors=[],dayOf=value=>String(value).slice(0,10)){
  const wanted=new Set(actors.map(upper)),people=new Map();
  for(const record of records){
   const actor=String(record.actor||'').trim(),pole=postId(record.pole);
   if(!actor||!pole||wanted.size&&!wanted.has(upper(actor)))continue;
   const day=dayOf(record.createdAt);
   if(!DAY.test(day))continue;
   if(!people.has(actor))people.set(actor,new Map());
   const days=people.get(actor);
   if(!days.has(day))days.set(day,new Set());
   days.get(day).add(pole);
  }
  const rows=[...people].map(([name,days])=>{
   const poles=[...days.values()].reduce((sum,set)=>sum+set.size,0);
   return {name,days:days.size,poles,perDay:days.size?poles/days.size:0};
  }).sort((a,b)=>b.poles-a.poles);
  const active=rows.filter(row=>row.days>0);
  return {rows,perDay:active.length?active.reduce((sum,row)=>sum+row.perDay,0)/active.length:0};
 }
 // Plano: preenche a capacidade (pontos) por chave ou por ponto, do maior MO para o menor.
 function plan(list,capacity,order='chave'){
  const todo=list.filter(point=>point.state==='a_mapear');
  const covered=new Set();let left=Math.max(0,Math.floor(capacity||0));
  if(order==='ponto'){
   for(const point of [...todo].sort((a,b)=>b.mo-a.mo||a.id.localeCompare(b.id))){if(left<=0)break;covered.add(point.id);left--;}
  }else{
   const blocks=new Map();
   for(const point of todo){const key=point.feeder+'\n'+point.block;if(!blocks.has(key))blocks.set(key,{mo:0,points:[]});const block=blocks.get(key);block.mo+=point.mo;block.points.push(point);}
   for(const block of [...blocks.values()].sort((a,b)=>b.mo/b.points.length-a.mo/a.points.length||b.mo-a.mo)){
    if(left<=0)break;
    for(const point of block.points.sort((a,b)=>b.mo-a.mo)){if(left<=0)break;covered.add(point.id);left--;}
   }
  }
  return covered;
 }
 function sum(list,covered){
  const out={points:0,mo:0,todo:0,todoMo:0,mapped:0,mappedMo:0,check:0,noId:0,covered:0,coveredMo:0};
  for(const point of list){
   out.points++;out.mo+=point.mo;
   if(point.state==='a_mapear'){out.todo++;out.todoMo+=point.mo;if(covered?.has(point.id)){out.covered++;out.coveredMo+=point.mo;}}
   else if(point.state==='mapeado'){out.mapped++;out.mappedMo+=point.mo;}
   else if(point.state==='verificar')out.check++;
   else out.noId++;
  }
  out.left=out.todo-out.covered;out.leftMo=out.todoMo-out.coveredMo;
  return out;
 }
 // Agrupa em polo → município → alimentador/chave para a tabela que abre por clique.
 function tree(list,covered){
  const poles=new Map();
  for(const point of list){
   const pole=point.pole||'Sem polo',town=point.municipality||'Sem município',key=point.feeder+' / '+(point.block||'sem chave');
   if(!poles.has(pole))poles.set(pole,{name:pole,items:[],children:new Map()});
   const p=poles.get(pole);p.items.push(point);
   if(!p.children.has(town))p.children.set(town,{name:town,items:[],children:new Map()});
   const t=p.children.get(town);t.items.push(point);
   if(!t.children.has(key))t.children.set(key,{name:key,items:[]});
   t.children.get(key).items.push(point);
  }
  const finish=node=>({name:node.name,items:node.items,total:sum(node.items,covered),
   children:node.children?[...node.children.values()].map(finish).sort((a,b)=>b.total.todoMo-a.total.todoMo||a.name.localeCompare(b.name,'pt-BR')):null});
  return [...poles.values()].map(finish).sort((a,b)=>b.total.todoMo-a.total.todoMo);
 }
 function money({motoqueiros=2,mensal=24000,start,end}){
  const m=months(start,end);
  return {months:m,total:motoqueiros*mensal*m};
 }
 return {ITENS,VALOR_US,postId,blockMunicipalities,points,filter,workdays,months,rhythm,plan,sum,tree,money};
});
