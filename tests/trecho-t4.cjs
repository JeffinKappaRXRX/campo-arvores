const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const T=require('../docs/trecho-t4.js');T.decide([['226-00100',''],['100','900'],['200','']]);
const p=T.pontos([{post:'100',section:'3'},{post:'200',section:''},{post:'100',section:'2'},{post:'300',section:'3'}]);
assert.deepEqual(p.map(x=>x.section),['4','4','2','3'],'T1/T2 pactuados não mudam');assert.equal(p[0].sectionBase,'3');
const a=T.arvores([{poste:'100',vao:'900',trecho:'T2'},{poste:'300',vao:'900',trecho:'T1'},{poste:'',vao:''}]);
assert.deepEqual(a.map(x=>x.trecho),['T4','T1',undefined]);
// Conferência: a MT manda pelo poste, pelo vão ou por passar junto.
const src=fs.readFileSync('docs/route-network-worker.js','utf8').replace(/^importScripts.*$/m,''),ctx=vm.createContext({self:{},Math,Map,Set});vm.runInContext(src,ctx);
const xy=[-68000000,-10000000,-68001000,-10000000],data={rows:[[77,0,0,0,1,0,0,'226-0010','11',0,xy]],ids:new Map([['77',0]]),bbox:new Int32Array([-68001000,-10000000,-68000000,-10000000])};
const r=ctx.onlyLowVoltage(data,[['poste','10','',-10.01,-68.5],['vao','5','77',-10.01,-68.5],['junto','6','',-10.00002,-68.0005],['longe','7','',-10.0002,-68.0005],['roça','8','1',-10.3,-68.9]]);
assert.deepEqual([...r],['longe','roça']);console.log('trecho-t4 OK');
