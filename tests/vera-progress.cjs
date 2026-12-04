'use strict';
const assert=require('node:assert/strict');
global.CampoRoutes=require('../docs/route-core.js');
const {ledger,select,annual,parkCatalogue,parkCoverage,parkReport}=require('../docs/vera-progress-core.js');

const span=(day,id,metres,section='1',source='')=>[day,id,metres,'AAL-01C9','RBR111',section,'URBANO',source];
const db=ledger({
 coverage:[span('2025-10-18','1',800),span('2026-05-02','1',800)],
 trees:[['2025-10-18','AAL-01C9','1','URBANO',5],['2026-05-02','AAL-01C9','1','URBANO',18]],
 orders:[{id:'1',status:'pendente',feeder:'AAL-01C9',day:'',inspector:'Bruno'}]
},{
 coverage:[span('2026-05-04','1',800),span('2026-05-08','2',600)],
 orders:[{id:'1',status:'executada',feeder:'AAL-01C9',day:'2026-05-08',inspector:'',team:'AFA-INRD01'}]
},{
 routes:[{id:'route',spans:[{id:'2',metres:600,section:'1',feeder:'AAL-01C9',block:'RBR111'}]},
  {id:'test',homologation:true,spans:[{id:'3',metres:3000}]}],
 visits:[{routeId:'route',day:'2026-05-06',ranges:[{spanId:'2',start:0,end:5000}]},
  {routeId:'test',day:'2026-05-07',ranges:[{spanId:'3',start:0,end:10000}]}]
});
assert.deepEqual(db.credited.map(row=>[row.day,row.source,row.metres]),[
 ['2025-10-18','VERA',800],['2026-05-02','VERA',800],['2026-05-06','ARBORA',300],['2026-05-08','SGM',300]
]);
assert.deepEqual(select(db,{period:'2026-05',field:'day',section:'12'}).periods.map(p=>[p.when,p.metres,p.accumulated,p.trees]),[
 ['2026-05-02',800,800,18],['2026-05-06',300,1100,0],['2026-05-08',300,1400,0]
]);
assert.equal(select(db,{period:'2026',field:'month',feeder:'TAN-01C6'}).metres,0);
assert.equal(select(db,{period:'2025',field:'month'}).trees,5);
const routed=ledger({coverage:[span('2026-05-01','1',800)]},{},{
 routes:[{id:'returned',returned:{reasonCode:'outro'},spans:[{id:'1',metres:800,section:1,feeder:'AAL-01C9',parallel:[{id:'9',metres:600,feeder:'AAL-01C2',flip:true}]}]},
  {id:'test-returned',returned:{reasonCode:'gestao_homologacao'},spans:[{id:'3',metres:3000,section:1,feeder:'AAL-01C9'}]}],
 visits:[{routeId:'returned',day:'2026-05-07',trackMetres:7000,ranges:[{spanId:'1',start:0,end:5000}]},
  {routeId:'returned',day:'2026-05-07',trackMetres:7000,ranges:[{spanId:'1',start:0,end:5000}]},
  {routeId:'test-returned',day:'2026-05-07',ranges:[{spanId:'3',start:0,end:10000}]}]
});
const a=select(routed,{period:'2026',field:'month',feeder:'AAL-01C9',section:'12'});
assert.deepEqual([a.metres,a.routeMetres,a.netRouteMetres],[800,400,0]);
const b=select(routed,{period:'2026',field:'month',feeder:'AAL-01C2'});
assert.deepEqual([b.metres,b.routeMetres,b.netRouteMetres],[300,300,300]);
assert.equal(select(routed,{period:'2026',field:'month',feeder:'AAL-01C2',section:'12'}).metres,0);

assert.deepEqual(db.orders.map(order=>[order.status,order.inspector]),[['executada','Bruno']]);
const goals=annual({credited:[
 {day:'2025-01-01',section:'1',metres:311005},
 {day:'2026-11-18',section:'1',metres:360300.48},
 {day:'2026-11-19',section:'3',metres:350000},
 {day:'2026-12-01',section:'1',metres:80000}
]},'2026-11-23');
assert.equal(goals[0].realised,360300.48);
assert.equal(goals[0].pending,0);
assert.equal(goals[1].advance,368600);
assert.ok(Math.abs(goals[2].advance-72700.48)<1e-6);
const catalogue=parkCatalogue({
 ids:['1','2','3','4','5'],metres:[800,600,1200,400,100],groupIds:[0,0,1,2,3],
 groups:[['AAL-01C9','1'],['TAN-01C5','2'],['AAL-01C9','3'],['TAN-01C5','']]
});
const park=parkReport(parkCoverage(db,catalogue,'2026-05-06'));
assert.deepEqual(park.map(row=>[row.section,row.total,row.done,row.pending,row.complete,row.partial]),[
 ['1',1400,1100,300,1,1],['2',1200,0,1200,0,0],['3',400,0,400,0,0],['',100,0,100,0,0],['total',3100,1100,2000,1,1]
]);
assert.equal(parkReport(parkCoverage(db,catalogue,'2026-05-09'),'AAL-01C9').at(-1).pending,400);
assert.equal(parkReport(parkCoverage(db,catalogue,'2026-05-09'),'TAN-01C5').at(-1).progress,0);
assert.equal(parkReport(parkCoverage(db,catalogue,'2025-12-31')).at(-1).done,800);
const territory=parkCatalogue({version:2,ids:['1','2','3','4'],metres:[800,600,1200,400],groupIds:[0,1,2,3],groups:[
 ['AAL-01C9','1','RBR111','RURAL','RIO BRANCO'],['AAL-01C9','2','RBR111','URBANO','RIO BRANCO'],
 ['TAN-01C5','3','TRQ111','URBANO','TARAUACA'],['TAN-01C5','3','TRQ112','RURAL','TARAUACA']
]});
const territorialCoverage=parkCoverage(db,territory,'2026-05-06');
const opportunity=require('../docs/vera-progress-core.js');
const macro=opportunity.opportunities(territorialCoverage);
assert.deepEqual([macro.total.total,macro.total.done,macro.total.pending],[2600,1100,1500]);
assert.deepEqual(macro.keys.map(row=>[row.block,row.pending]),[['TRQ111',1200],['RBR111',300]]);
assert.equal(macro.municipalities.length,2);
const onlyRural=opportunity.opportunities(territorialCoverage,{scope:'rural'});
assert.deepEqual([onlyRural.total.total,onlyRural.total.pending],[1200,400]);
const {feederReport,electricalSetReference,treeKeyCounts,treeKey}=require('../docs/vera-feeder-coverage.js');
const treeCounts=treeKeyCounts([
 {alimentador:'aal-01c9',chave:'old',vao:'1'},
 {alimentador:'AAL-01C9',raw:{key:'rbr111'}},
 {alimentador:'TAN-01C5',chave:'RBR111'},
 {alimentador:'TAN-01C5',vao:'1'}
],territory,opportunity.parkSpanIndex);
assert.equal(treeCounts.get(treeKey('AAL-01C9','RBR111')),2);
assert.equal(treeCounts.get(treeKey('TAN-01C5','RBR111')),1);
assert.equal(treeCounts.get(treeKey('TAN-01C5','')),1);
const attested=ledger({coverage:[span('2025-10-18','1',800)]},{},{},[
 {id:'manual',day:'2026-11-30',ranges:[['2',0,10000]]}
]);
assert.equal(parkCoverage(attested,territory,'2026-11-29')[1].done,0);
const withManual=parkCoverage(attested,territory,'2026-11-30',true);
assert.equal(withManual[1].done,600);
assert.deepEqual([...withManual[1].sources],['Confirmação manual']);
assert.equal(attested.credited.length,1,'ajuste administrativo não atribui uma OS ou uma visita');
const {indexReferences}=require('../docs/ciclo-conjuntos.js');
const reference=electricalSetReference([
 {alim:'AAL-01C9',chave:'RBR111',conj:123},
 {alim:'TAN-01C5',chave:'TRQ111',conj:'Tarauacá'},
 {alim:'OTHER',chave:'RBR111',conj:'Outro'},
],{123:'Acrelândia'},indexReferences);
const report=feederReport(territorialCoverage,{reference});
assert.deepEqual(report.feeders.map(row=>[row.feeder,row.total,row.done,row.pending]),[
 ['AAL-01C9',1400,1100,300],['TAN-01C5',1600,0,1600]
]);
assert.deepEqual(report.feeders[1].keys.map(row=>[row.block,row.total]),[['TRQ111',1200],['TRQ112',400]]);
assert.equal(report.total.progress,1100/3000,'percentage is weighted by network length');
assert.deepEqual(report.conjuntos,['ACRELÂNDIA','TARAUACÁ']);
const filtered=feederReport(territorialCoverage,{section:'1',perimeter:'RURAL',block:'rbr111',conjunto:'ACRELÂNDIA',status:'complete',reference});
assert.equal(filtered.complete,1);
assert.equal(filtered.total.progress,1);
assert.equal(filtered.feeders[0].keys[0].block,'RBR111');
assert.equal(feederReport(territorialCoverage,{perimeter:'URBANO',conjunto:'ACRELÂNDIA',status:'pending',reference}).total.progress,.5);
assert.equal(feederReport(territorialCoverage,{conjunto:'unassigned',reference}).total.total,400);
assert.equal(feederReport(territorialCoverage,{section:'3',block:'RBR111',reference}).feeders.length,0);
const allYears=parkCoverage(db,territory,'2026-12-31',true);
const pactuado=feederReport(allYears,{eligible:opportunity.pactuado,reference});
assert.equal(pactuado.total.total,2600,'T3 rural só entra na rede geral');
assert.equal(pactuado.total.done,1400,'vão repetido em VERA 2025, VERA 2026 e SGM conta uma vez');
assert.deepEqual([pactuado.completeKeys,pactuado.pendingKeys],[1,1]);
assert.deepEqual(pactuado.feeders[0].keys[0].sources,['ARBORA','SGM','VERA 2025','VERA 2026']);
assert.equal(pactuado.feeders[0].lastInspection,'2026-05-08');
const earlyReport=feederReport(parkCoverage(db,territory,'2025-12-31',true),{eligible:opportunity.pactuado});
assert.equal(earlyReport.total.done,800);
assert.deepEqual(earlyReport.feeders[0].sources,['VERA 2025']);
assert.deepEqual(feederReport(allYears,{eligible:opportunity.pactuado,status:'uninspected'}).feeders.map(row=>row.feeder),['TAN-01C5']);
assert.equal(feederReport(allYears,{eligible:opportunity.pactuado,section:'3',perimeter:'RURAL'}).feeders.length,0);
const almost=feederReport([
 {feeder:'A',block:'ONE',zone:'URBANO',section:'1',total:1000,done:937,spans:1000,complete:937},
 {feeder:'B',block:'TWO',zone:'URBANO',section:'1',total:1000,done:900,spans:1000,complete:900}
],{status:'complete'});
assert.deepEqual(almost.feeders.map(row=>[row.feeder,row.pending,row.done,row.measured]),[['A',0,1000,937]]);
assert.deepEqual([almost.complete,almost.pending,almost.completeKeys],[1,1,1]);
const previousCoverage=ledger({coverage:[span('2025-10-18','1',937)]});
const tolerancePark=parkCatalogue({version:2,ids:['1','2'],metres:[937,63],groupIds:[0,0],
 groups:[['AAL-01C9','1','RBR111','URBANO','RIO BRANCO']]});
const planned2025=opportunity.planningCoverage(previousCoverage,tolerancePark,'2025-12-31');
assert.equal(planned2025.coverage[0].done,1000);
assert.equal(planned2025.coverage[0].measured,937);
assert.deepEqual(planned2025.ranges.get('2'),[[0,10000]]);
assert.equal(opportunity.opportunities(planned2025.coverage).keys[0].pending,0);
assert.equal(parkCoverage(previousCoverage,tolerancePark,'2025-12-31')[0].done,937);
const ambiguous=electricalSetReference([
 {alim:'AAL-01C9',chave:'RBR111',conj:'Primeiro'},
 {alim:'AAL-01C9',chave:'RBR111',conj:'Segundo'},
],{},indexReferences);
assert.equal(ambiguous({feeder:'AAL-01C9',block:'RBR111'}),'');
const ranges=opportunity.rangesAt(db.events,'2026-05-06');
assert.deepEqual([...opportunity.pendingSpans(territory,macro.keys[1].groups,ranges)],[['2',[[0,5000]]]]);
const post=opportunity.pruningPostId('226-001234.0'),mapped=new Map([['1234',1]]);
assert.equal(post,'1234');
assert.equal(opportunity.pruningPostId('-9.0001,-67.135'),'', 'map coordinates do not stand in for a post ID');
assert.deepEqual(opportunity.pruningComparison(post,3,mapped,true),{mapped:1,pointMapped:true,difference:2});
assert.deepEqual(opportunity.pruningComparison('999',3,mapped,true),{mapped:0,pointMapped:false,difference:null});
assert.deepEqual(opportunity.pruningComparison('999',3,mapped,false),{mapped:0,pointMapped:null,difference:null});
assert.deepEqual(opportunity.pruningComparison(post,0,mapped,true),{mapped:1,pointMapped:true,difference:0});
console.log('Histórico, deduplicação, SGM, metas e saldo do parque por trecho verificados.');
