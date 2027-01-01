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
assert.deepEqual([...r.t4],['longe','roça']);
assert.deepEqual([...r.vaos].map(([k,l])=>k+':'+[...l]),['poste:77','vao:77','junto:77']);
// Sem trecho: recebe o do vão da MT; no encontro vale T1; quem já tinha trecho não muda.
global.GestaoVeraBridge={park:{ids:['77','78','79'],groupIds:[0,1,2],totals:[{section:'2'},{section:'1'},{section:''}]}};
assert.equal(T.liga([['400','',['77','78']],['','77',['77']],['500','',['79']]]),true);
const q=T.pontos([{post:'400',section:'',feeder:'A',lat:-10,lon:-68},{post:'500',section:'',feeder:'A',lat:-10,lon:-68.001},{post:'600',section:'3',feeder:'A',lat:-10,lon:-68.0012},{post:'700',section:'',feeder:'B',lat:-10,lon:-68.001}]);
assert.deepEqual(q.map(x=>x.section),['1','3','3','']);assert.equal(q[0].sectionBase,'');
assert.deepEqual(T.pontos([{post:'400',section:''},{post:'1',section:'1'}],{pacto:true}).map(x=>x.section+!!x.novoT12),['true','1false'],'meta pactuada não muda');
assert.deepEqual(T.arvores([{poste:'',vao:'77',trecho:''},{poste:'400',vao:'',trecho:'T3'}]).map(x=>x.trecho),['T2','T3']);
console.log('trecho-t4 OK');
