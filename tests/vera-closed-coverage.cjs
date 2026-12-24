const assert=require('node:assert/strict');
global.CampoRoutes=require('../docs/route-core.js');
const progress=require('../docs/vera-progress-core.js');
const feeders=require('../docs/vera-feeder-coverage.js');

const day='2026-12-18',closureDay='2026-12-21',feeder='TEST-01C1';
const spanIds=['fully-read','part-read','remaining','urban-third'];
const catalogue=progress.parkCatalogue({
 version:2,ids:spanIds,metres:[50,45,5,40],groupIds:[0,1,2,3],
 groups:[[feeder,'1','K1','URBANO'],[feeder,'2','K2','URBANO'],[feeder,'2','K3','RURAL'],[feeder,'3','K4','URBANO']]
});
const rows=[
 [day,'fully-read',50,feeder,'K1','1','URBANO','A']
];
const routes=[{id:'first-part',spans:[{id:'part-read',metres:45,feeder,block:'K2',section:'2',zone:'URBANO'}]}];
const visits=[
 {routeId:'first-part',day,ranges:[{spanId:'part-read',start:0,end:7778}]},
 {routeId:'first-part',day:closureDay,ranges:[],closeRoute:true}
];
const ledger=progress.ledger({coverage:rows},{},{routes,visits});
const early=progress.planningCoverage(ledger,catalogue,day);
assert.equal(feederProgress(early,'12').progress,.85001);
assert.equal(early.ranges.has('remaining'),false);

const final=progress.planningCoverage(ledger,catalogue,closureDay,true);
assert.equal(feederProgress(final,'12').progress,1);
assert.equal(feederProgress(final,'12').confirmed,95);
assert.equal(Math.round(feederProgress(final,'12').measured),85);
assert.deepEqual(final.ranges.get('remaining'),[[0,10000]]);
assert.equal(final.ranges.has('urban-third'),false);
assert.equal(feederProgress(final).pending,40);
assert(final.coverage[1].sources.has('ARBORA · rota encerrada'));
assert.equal(final.coverage[1].lastInspection,closureDay);
assert.equal(ledger.credited.reduce((sum,row)=>sum+row.metres,0),85.001);
const duplicate=progress.planningCoverage({...ledger,closed:[...ledger.closed,...ledger.closed]},catalogue,closureDay);
assert.equal(feederProgress(duplicate,'12').confirmed,95);

function feederProgress(result,section=''){
 return feeders.feederReport(result.coverage,{section,eligible:progress.pactuado}).feeders[0];
}
console.log('PASS: fechamento faz T1+T2 chegar a 100% para planejamento, preserva medição, data e saldo T3.');
