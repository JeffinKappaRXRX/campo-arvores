const assert=require('node:assert/strict');
const Routes=require('../docs/route-core.js');
const Projection=require('../docs/coverage-projection-core.js');

const span=(id,metres,section,locality='Rio Branco')=>({id,metres,section,locality,line:[[0,0],[.01,.01]]});
const routes=[
 {id:'luc-1',assignee:'luc',operator:'Lucivaldo',section:'1',locality:'Rio Branco',spans:[span('L1',10000,'1'),span('L2',6000,'2')]},
 {id:'her-1',assignee:'her',operator:'Herlen',section:'1',locality:'Rio Branco',spans:[span('H1',8000,'1'),span('H2',4000,'2')]},
 {id:'test',assignee:'luc',operator:'Lucivaldo',homologation:true,spans:[span('X',999000,'1')]},
];
const visit=(id,routeId,day,startHour,endHour,spanId)=>({id,routeId,day,startedAt:`${day}T${String(startHour).padStart(2,'0')}:00:00Z`,endedAt:`${day}T${String(endHour).padStart(2,'0')}:00:00Z`,ranges:[{spanId,start:0,end:Routes.FULL}]});
const visits=[
 visit('lv1','luc-1','2026-12-01',8,16,'L1'),visit('lv2','luc-1','2026-12-02',8,12,'L2'),
 visit('hv1','her-1','2026-12-01',8,16,'H1'),visit('hv2','her-1','2026-12-02',8,12,'H2'),
 visit('tv','test','2026-12-01',0,16,'X'),
];
const people=Projection.profiles({routes,visits},['luc','her'],{sections:['1','2']});
assert.deepEqual(people.map(p=>[p.name,p.km,p.days,p.hours,p.meanDaily,p.kmPerHour]),[
 ['Herlen',12,2,12,6,1],
 ['Lucivaldo',16,2,12,8,16/12],
]);

const coverage=[
 {municipality:'Rio Branco',section:'1',total:100000,done:20000,spans:100},
 {municipality:'RIO BRANCO',section:'2',total:50000,done:10000,spans:50},
 {municipality:'Cruzeiro do Sul',section:'1',total:900000,done:0,spans:900},
];
const network=Projection.network(coverage,'Rio Branco',['1','2']);
assert.deepEqual(network.map(r=>[r.section,r.total,r.done,r.pending]),[['1',100000,20000,80000],['2',50000,10000,40000]]);
const result=Projection.estimate(network,people,{mode:'daily',target:'remaining',start:'2026-12-15',daysPerWeek:5});
assert.equal(result.capacity,14);
assert.equal(result.meanIndividual,7);
assert.equal(result.targetKm,120);
assert.equal(result.endDate,'2026-12-25');
assert.equal(result.rows[0].endDate,'2026-12-22');
const hourly=Projection.estimate(network,people,{mode:'hourly',hoursPerDay:8,target:'remaining',start:'2026-12-15',daysPerWeek:5});
assert.equal(Math.round(hourly.capacity*1000)/1000,18.667);
assert.equal(Projection.finishDate('2026-12-19',1,5),'2026-12-21','sábado avança para segunda');
console.log('PASS projection: Lucivaldo + Herlen, km/dia e km/h, saldo T1/T2, trabalho paralelo e data final útil.');
