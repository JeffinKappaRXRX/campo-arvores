'use strict';
// Núcleo do controle mensal dos motoqueiros (sem tela): meta mensal em postes/US/R$, medição dos postes levantados,
// compensação do que faltou nos meses fechados, projeção do mês e sugestão de despacho por chave.
(root=>{
 const DAY=/^\d{4}-\d{2}-\d{2}$/;
 const upper=value=>String(value??'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toUpperCase().replace(/\s+/g,' ');
 const iso=date=>date.toISOString().slice(0,10);
 const addDays=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return iso(d);};
 const MONTHS=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
 const DEFAULTS={start:'2027-02-01',months:4,monthly:48000,usPerPost:0.53,usValue:81.15,t12:[780,900,900,890],
  holidays:['2027-02-08','2027-02-09','2027-03-26','2027-04-21'],minPerDay:16};
 function isWorkday(day,holidays){const w=new Date(day+'T12:00:00Z').getUTCDay();return w!==0&&w!==6&&!holidays.has(day);}
 function workdaysBetween(from,to,holidays){let n=0;if(!DAY.test(from)||!DAY.test(to))return 0;for(let d=from,g=0;d<=to&&g<800;d=addDays(d,1),g++)if(isWorkday(d,holidays))n++;return n;}
 // Meses do contrato com meta em postes (arredondada) e a divisão T1+T2 × complemento.
 function plan(config={}){
  const c={...DEFAULTS,...config},holidays=new Set(c.holidays||[]);
  const perPost=c.usPerPost*c.usValue,meta=Math.round(c.monthly/perPost);
  const out=[];let [y,m]=c.start.split('-').map(Number);
  for(let i=0;i<c.months;i++){
   const start=`${y}-${String(m).padStart(2,'0')}-01`,next=m===12?`${y+1}-01-01`:`${y}-${String(m+1).padStart(2,'0')}-01`,end=addDays(next,-1);
   const t12=Math.min(meta,Math.max(0,Number(c.t12?.[i])||0));
   out.push({key:start.slice(0,7),label:MONTHS[m-1]+'/'+String(y).slice(2),start,end,workdays:workdaysBetween(start,end,holidays),meta,t12,complement:meta-t12});
   m++;if(m>12){m=1;y++;}
  }
  return {config:c,perPost,meta,months:out,holidays};
 }
 const sameActor=(a,b)=>{const x=upper(a),y=upper(b);return Boolean(x&&y)&&(x===y||x.split(' ')[0]===y.split(' ')[0]&&x.split(' ')[0].length>=4);};
 // Postes levantados no período pelos motoqueiros: primeiro cadastro de árvore no poste, ou "não existe mais" confirmado.
 // Cada poste conta uma vez (data mais antiga). kind: t12 (ponto de poda T1/T2), t3 (ponto de poda T3) ou outro (poste sem histórico de poda).
 function measure({records=[],answers=[],points=[],actors=[],start,end,dayOf,postId,onlyPruning=false}){
  const pointBy=new Map(points.filter(p=>p.post).map(p=>[p.post,p])),who=name=>actors.find(a=>sameActor(a,name))||null;
  const best=new Map();
  const take=(post,day,actor,source)=>{
   if(!post||!DAY.test(day)||day<start||day>end)return;
   const old=best.get(post);if(old&&old.day<=day)return;
   best.set(post,{post,day,actor,source});
  };
  for(const r of records){const actor=who(r.actor);if(actor)take(postId(r.pole),dayOf(/^sv_/.test(r.id)&&r.updatedAt?r.updatedAt:r.createdAt),actor,'cadastro');}
  // Conferir em campo uma prévia de Street View vale como levantamento do poste.
  for(const a of answers){if(a.answer!=='existe'||!(a.treeIds||[]).some(id=>/^sv_/.test(id)))continue;const actor=who(a.actorName||a.actor);if(actor)take(postId(a.post),dayOf(a.createdAt),actor,'previa_confirmada');}
  for(const a of answers){if(a.answer!=='nao_existe'||a.confirmationMode==='admin_remote')continue;const actor=who(a.actorName||a.actor);if(actor)take(postId(a.post),dayOf(a.createdAt),actor,'nao_existe');}
  const out=[];
  for(const item of best.values()){
   const p=pointBy.get(item.post),kind=!p?'outro':p.section==='1'||p.section==='2'?'t12':'t3';
   if(onlyPruning&&kind==='outro')continue;
   out.push({...item,month:item.day.slice(0,7),kind,section:p?.section||'',feeder:p?.feeder||'',block:p?.block||'',municipality:p?.municipality||''});
  }
  return out.sort((a,b)=>a.day.localeCompare(b.day)||a.post.localeCompare(b.post));
 }
 // Situação mês a mês com compensação: o que faltou (ou sobrou) nos meses já fechados é repartido entre os meses que restam.
 function control(planned,measured,today,actors=[]){
  const {months,holidays,perPost}=planned,count=Math.max(1,actors.length);
  const byMonth=new Map(months.map(m=>[m.key,{t12:0,t3:0,outro:0,total:0,people:new Map()}]));
  for(const item of measured){
   const m=byMonth.get(item.month);if(!m)continue;
   m[item.kind]++;m.total++;
   if(!m.people.has(item.actor))m.people.set(item.actor,{total:0,t12:0,t3:0,outro:0,days:new Set(),byDay:new Map()});
   const p=m.people.get(item.actor);p.total++;p[item.kind]++;p.days.add(item.day);p.byDay.set(item.day,(p.byDay.get(item.day)||0)+1);
  }
  let carried=0;const rows=[];
  months.forEach((m,i)=>{
   const done=byMonth.get(m.key),closed=today>m.end,current=today>=m.start&&today<=m.end,future=today<m.start;
   const remainingMonths=months.length-i;
   const adjusted=Math.max(0,Math.round(m.meta+(closed||current?carried/remainingMonths:carried/remainingMonths)));
   const target=closed?m.meta:adjusted;
   const elapsed=closed?m.workdays:current?workdaysBetween(m.start,addDays(today,-1),holidays)+(isWorkday(today,holidays)?1:0):0;
   const left=closed?0:current?Math.max(0,m.workdays-elapsed):m.workdays;
   const pace=elapsed?done.total/elapsed:0;
   const projection=closed?done.total:current?Math.round(done.total+pace*left):0;
   const missing=Math.max(0,target-done.total);
   const needPerDay=left?missing/left/count:0;
   const status=closed?(done.total>=m.meta?'cumprido':'abaixo'):current?(projection>=target?'no ritmo':'atrasado'):'a iniciar';
   rows.push({...m,closed,current,future,target,adjusted,done:done.total,t12Done:done.t12,t3Done:done.t3,outroDone:done.outro,people:done.people,
    us:done.total*planned.config.usPerPost,value:done.total*perPost,elapsed,left,pace,projection,missing,needPerDay,status,carriedIn:carried});
   if(closed){carried+=m.meta-done.total;}
  });
  return {rows,carried,perPost};
 }
 // Semanas (segunda a domingo) do mês, com a meta proporcional aos dias úteis.
 function weeks(row,holidays,measured,actors){
  const out=[];let d=row.start;const w=new Date(d+'T12:00:00Z').getUTCDay();let monday=addDays(d,-((w+6)%7));
  while(monday<=row.end){
   const from=monday<row.start?row.start:monday,to=addDays(monday,6)>row.end?row.end:addDays(monday,6);
   const wd=workdaysBetween(from,to,holidays),target=row.workdays?Math.round(row.target*wd/row.workdays):0;
   const people=new Map(actors.map(a=>[a,0]));let total=0;
   for(const item of measured)if(item.day>=from&&item.day<=to){total++;people.set(item.actor,(people.get(item.actor)||0)+1);}
   out.push({from,to,workdays:wd,target,total,people});
   monday=addDays(monday,7);
  }
  return out;
 }
 // Sugestão de despacho: pontos ainda sem levantamento, por chave (T1, depois T2; T3 da mesma chave como complemento),
 // rotas de ~1 dia juntando chaves pequenas do mesmo alimentador/cidade, repartidas entre os motoqueiros até completar os dias.
 function suggest(points,{actors=[],perDay=26,days=5,includeT3=true,busy=new Set(),start=''}={}){
  perDay=Math.max(1,Math.round(perDay));
  const todo=points.filter(p=>p.post&&p.lat!=null&&!busy.has(p.post)&&(p.state==='a_mapear'||p.answer?.answer==='nao_verificado'));
  const blocks=new Map();
  for(const p of todo){
   const k=p.municipality+'\n'+p.feeder+'\n'+p.block;
   if(!blocks.has(k))blocks.set(k,{key:k,municipality:p.municipality,pole:p.pole,feeder:p.feeder,block:p.block,t1:[],t2:[],t3:[]});
   const b=blocks.get(k);(p.section==='1'?b.t1:p.section==='2'?b.t2:b.t3).push(p);
  }
  const list=[...blocks.values()].map(b=>({...b,points:[...b.t1,...b.t2,...(includeT3||!b.t1.length&&!b.t2.length?b.t3:[])]}))
   .filter(b=>b.points.length&&(includeT3||b.t1.length||b.t2.length))
   .sort((a,b)=>b.t1.length-a.t1.length||b.t2.length-a.t2.length||b.points.length-a.points.length||a.key.localeCompare(b.key));
  const routes=[],used=new Set();
  for(let i=0;i<list.length;i++){
   if(used.has(i))continue;used.add(i);
   const group=[list[i]];let n=list[i].points.length;
   for(let j=i+1;j<list.length&&n<perDay*.8;j++){
    if(used.has(j))continue;const b=list[j];
    if(b.feeder!==list[i].feeder||b.municipality!==list[i].municipality||n+b.points.length>perDay*1.15)continue;
    used.add(j);group.push(b);n+=b.points.length;
   }
   const pts=group.flatMap(b=>b.points);
   routes.push({municipality:list[i].municipality,pole:list[i].pole,feeder:list[i].feeder,blocks:group.map(b=>b.block).filter(Boolean),points:pts,
    t1:pts.filter(p=>p.section==='1').length,t2:pts.filter(p=>p.section==='2').length,t3:pts.filter(p=>p.section!=='1'&&p.section!=='2').length,
    retorno:pts.filter(p=>p.answer?.answer==='nao_verificado').length,sections:[...new Set(pts.map(p=>p.section).filter(Boolean))].sort(),days:Math.max(1,Math.ceil(pts.length/perDay))});
  }
  const people=(actors.length?actors:['Motoqueiro']).map(name=>({name,used:0,routes:[]}));
  for(const r of routes){
   const free=people.filter(p=>p.used<days).sort((a,b)=>a.used-b.used)[0];
   if(!free)break;
   r.firstDay=free.used+1;r.lastDay=free.used+r.days;r.overflow=r.lastDay>days;free.used+=r.days;
   r.startDate=start?nthWorkday(start,r.firstDay-1):'';
   free.routes.push(r);
  }
  const assigned=people.flatMap(p=>p.routes);
  return {people,routes:assigned,left:todo.length-assigned.reduce((s,r)=>s+r.points.length,0),candidates:todo.length};
 }
 function nthWorkday(start,n,holidays=new Set(DEFAULTS.holidays)){let d=start,k=0,g=0;while(!isWorkday(d,holidays)&&g++<15)d=addDays(d,1);while(k<n&&g++<400){d=addDays(d,1);if(isWorkday(d,holidays))k++;}return d;}
 const api={DEFAULTS,plan,measure,control,weeks,suggest,workdaysBetween,isWorkday,addDays,sameActor,nthWorkday};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.CampoControleMotoqueiros=api;
})(typeof window!=='undefined'?window:globalThis);
