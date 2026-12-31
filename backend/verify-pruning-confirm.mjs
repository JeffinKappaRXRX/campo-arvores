import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {replacePruningModule,replacePruningRelease} from './build-pruning-confirm.mjs';

const sql=new DatabaseSync(':memory:');
for(const file of ['shared-schema.sql','vera-schema.sql','homologacao-schema.sql'])
 sql.exec(await fs.readFile(new URL(file,import.meta.url),'utf8'));
sql.exec(`CREATE TABLE campo_admin_locks(tree_id TEXT PRIMARY KEY,expires_at INTEGER);
 CREATE TABLE campo_routes(assignee TEXT,data TEXT);
 CREATE TABLE campo_route_returns(assignee TEXT,data TEXT);`);
sql.prepare('INSERT INTO campo_routes(assignee,data) VALUES(?,?)').run('qa',JSON.stringify({
 id:'qa-route',spans:[{poles:['3563433','6642851']}]
}));
let race=null;
class Statement{
 constructor(query,args=[]){this.query=query;this.args=args;}
 bind(...args){return new Statement(this.query,args);}
 async all(){return {results:sql.prepare(this.query).all(...this.args)};}
 async first(){return sql.prepare(this.query).get(...this.args);}
 async run(){return sql.prepare(this.query).run(...this.args);}
}
const db={prepare:query=>new Statement(query),async batch(statements){
 sql.exec('BEGIN');
 try{if(race&&statements.some(s=>s.query.includes('INTO campo_pruning_answers ('))){const change=race;race=null;change();}for(const s of statements)await s.run();sql.exec('COMMIT');}
 catch(error){sql.exec('ROLLBACK');throw error;}
}};
const pruning=await fs.readFile(new URL('./pruning-confirm.js',import.meta.url),'utf8');
const smoke='// before\n// O inspetor recebe só os pontos de poda\nasync function pruningConfirmAPI(request,env){}\n\nconst CENTRAL_NAME="preserved";';
assert(replacePruningModule(smoke,pruning).startsWith('// before\n'+pruning.trimEnd()));
assert(replacePruningModule(smoke,pruning).endsWith('\nconst CENTRAL_NAME="preserved";'));
assert.throws(()=>replacePruningModule('// incorrect source',pruning),/não foi encontrada/);
const withMap=smoke+'\nif(r.veraPositionOnly)return {...b,...current,\n};\nconst view={veraPositionOnly:r.veraPositionOnly===true,managementPosition:true};';
assert(replacePruningRelease(withMap,pruning).includes('pruningPoleChanged:Boolean(r.pruningPoleCorrection)'));
const context=vm.createContext({URL,Response,
 sharedId:id=>typeof id==='string'&&/^[\w-]{1,100}$/.test(id),
 sharedError:(message,status=400)=>Object.assign(Error(message),{status}),
 sharedCoordinate:(v,max)=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Math.abs(Number(v))<=max,
 historyBaseline:async()=>null,historyBaseData:(row,id)=>({id,pole:row.poste,lat:row.lat,lon:row.lon,photos:[],baseline:true}),
 historyBaselineStatements:()=>[],realtimePublish:async()=>{},
 ROUTE_TABLES:[],visibleRoutes:routes=>routes,routeIsTest:()=>false,CampoRoutes:{identifier:()=>true},
 sharedBody:r=>r.json(),adminDb:async()=>db,json:(data,status=200)=>Response.json(data,{status}),isAdministrator:()=>false,
 CampoVeraProgress:{pruningPostId:value=>String(value??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'').replace(/^0+/,'')},
 VERA_PROGRESS_PRUNING:'dataset'
});
vm.runInContext(pruning,context);
const env={CAMPO_USER:{id:'qa',name:'Inspetor de teste'},LOGIN_GUARD:{getWithMetadata:async()=>({value:{rows:[['3563433','RBR','CH1','1','U','pendente',3,'',-9.97,-67.81],['6642851','RBR','CH1','1','U','pendente',1,'',-9.9702,-67.81]]}})}};
const call=async (id,treeIds,trees=treeIds?.length,activeEnv=env,extra={})=>{
 const response=await context.pruningConfirmAPI(new Request('https://qa.invalid/api/field/pruning-answer',{
  method:'POST',body:JSON.stringify({id,post:'3563433',answer:'existe',trees,treeIds,...extra})}),activeEnv);
 return {status:response.status,body:await response.json()};
};
const insert=(id,pole,deleted=0,data={})=>sql.prepare('INSERT INTO shared_trees(id,data,version,deleted,updated_at,last_op,actor) VALUES(?,?,1,?,?,?,?)')
 .run(id,JSON.stringify({id,pole,lat:-9.97,lon:-67.81,...data}),deleted,'2026-12-22','op-'+id,'qa');
insert('tree-local','226-03563433');
insert('tree-near','6642851',0,{lat:-9.9702,photos:[{id:'evidence',assetId:'photo-01'}]});
insert('tree-deleted','3563433',1);
sql.prepare("INSERT INTO vera_meta(key,value) VALUES('generation','qa-generation')").run();
sql.prepare('INSERT INTO vera_trees(generation,id,data) VALUES(?,?,?)').run('qa-generation','historical',JSON.stringify({poste:'3563433'}));
assert.equal((await call('test-auth',['tree-local'],1,{})).status,403);
assert.equal((await call('test-quantity',['tree-local'],3)).status,422);
assert.equal((await call('test-duplicates',['tree-local','tree-local'])).status,422);
assert.equal((await call('test-different-pole',['tree-local','tree-near'])).status,422);
assert.equal((await call('test-deleted',['tree-deleted'])).status,422);
assert.equal((await call('test-waiting',['tree-local','vera-historical','tree-offline'])).status,409);
assert.equal(sql.prepare('SELECT count(*) n FROM campo_pruning_answers').get().n,0);
insert('tree-offline','3563433');
const ids=['tree-local','vera-historical','tree-offline'];
const saved=await call('test-waiting',ids);
assert.equal(saved.status,201);
assert.deepEqual(saved.body.answer.treeIds,ids);
assert.equal(saved.body.answer.trees,3);
const retry=await call('test-waiting',ids);
assert.equal(retry.body.answer.id,saved.body.answer.id);
const {latest,history}=await vm.runInContext('pruningLatestAnswers',context)(db);
assert.equal(history,1);
assert.deepEqual(Array.from(latest.get('3563433').treeIds),ids);
assert.equal((await call('test-legacy',undefined,2)).status,201);
assert.equal((await call('test-source-answer',['tree-near'],1,env,{post:'6642851'})).status,201);
insert('tree-far','6642851',0,{lat:-9.98});
const moves=[{id:'tree-near',from:'6642851'}];
assert.equal((await call('test-unassigned',['tree-near'],1,{...env,CAMPO_USER:{id:'outside'}},{poleChanges:moves})).status,422);
assert.equal((await call('test-far',['tree-far'],1,env,{poleChanges:[{id:'tree-far',from:'6642851'}]})).status,422);
const current=id=>JSON.parse(sql.prepare('SELECT data FROM shared_trees WHERE id=?').get(id).data);
race=()=>sql.prepare("UPDATE shared_trees SET version=version+1 WHERE id='tree-local'").run();
const conflict=await call('test-race',['tree-near','tree-local'],2,env,{poleChanges:moves});
assert.equal(conflict.status,409,JSON.stringify(conflict.body));
assert.equal(current('tree-near').pole,'6642851','concurrent changes block the entire batch');
await new Promise(resolve=>setTimeout(resolve,2));
const linked=await call('test-relink',['tree-near','tree-local'],2,env,{poleChanges:moves});
assert.equal(linked.status,201,JSON.stringify(linked.body));
assert.equal(current('tree-near').pole,'3563433');
assert.equal(current('tree-near').lat,-9.9702);
assert.deepEqual(current('tree-near').photos,[{id:'evidence',assetId:'photo-01'}]);
assert.equal(current('tree-near').pruningPoleCorrection.from,'6642851');
const oldPoint=await vm.runInContext('pruningLatestAnswers',context)(db);
assert.equal(oldPoint.latest.get('6642851').answer,'nao_verificado');
assert.equal((await call('test-relink',['tree-near','tree-local'],2,env,{poleChanges:moves})).status,201);
sql.prepare('INSERT INTO vera_trees(generation,id,data) VALUES(?,?,?)').run('qa-generation','near-vera',
 JSON.stringify({poste:'6642851',lat:-9.9702,lon:-67.81}));
const vera=await call('test-vera-pole',['vera-near-vera'],1,env,{poleChanges:[{id:'vera-near-vera',from:'6642851'}]});
assert.equal(vera.status,201,JSON.stringify(vera.body));
assert.equal(current('vera-near-vera').pole,'3563433');
assert.equal(current('vera-near-vera').veraPositionOnly,true);
assert.equal(current('vera-near-vera').lat,-9.9702);
console.log('PASS: vínculo direto, concorrência sem ajuste parcial, fotos, VERA, revisão do poste anterior, fila e idempotência.');

const adminEnv={...env,CAMPO_USER:{id:'qa-admin',name:'Administradora QA',role:'admin'}};
const noTree={answer:'nao_existe'};
const inspectorNoGps=await call('test-no-gps',undefined,0,env,noTree);
assert.equal(inspectorNoGps.status,422);
assert.equal((await call('test-no-remote-spoof',undefined,0,env,{...noTree,adminConfirmation:true})).status,403);
assert.equal((await call('test-no-bad-accuracy',undefined,0,env,{...noTree,lat:-9.97,lon:-67.81,accuracy:null})).status,422);
assert.equal((await call('test-no-too-far',undefined,0,env,{...noTree,lat:-9.975,lon:-67.81,accuracy:5})).status,422);
const inspectorInField=await call('test-no-with-gps',undefined,0,env,{...noTree,lat:-9.97,lon:-67.81,accuracy:5});
assert.equal(inspectorInField.status,201);
assert.equal(inspectorInField.body.answer.distance,0);
assert.equal(inspectorInField.body.answer.confirmationMode,undefined);
const adminAway=await call('test-no-admin',undefined,0,adminEnv,{...noTree,adminConfirmation:true,lat:-9.5,lon:-67,accuracy:5});
assert.equal(adminAway.status,201,JSON.stringify(adminAway.body));
assert.equal(adminAway.body.answer.confirmationMode,'admin_remote');
assert.equal(adminAway.body.answer.actor,'qa-admin');
assert.equal(adminAway.body.answer.distance,null);
assert.equal(adminAway.body.answer.lat,null);
assert.equal(adminAway.body.answer.lon,null);
assert.equal(adminAway.body.answer.accuracy,null);
assert.equal(adminAway.body.answer.reason,'Confirmação administrativa sem GPS');
assert.equal((await call('test-no-admin-missing-flag',undefined,0,adminEnv,noTree)).status,422);
console.log('PASS: confirmação remota somente para administrador autenticado, com auditoria e sem GPS residencial.');
const poleEnv={...env,LOGIN_GUARD:{getWithMetadata:async()=>({metadata:{updatedAt:'u'},value:{rows:[
 ['226-03563433','A','','','','executada',2,'2025-03-10'],['3563433','A','','','','executada',1,'2025-03-10'],
 ['3563433','A','','','','executada',1,'2026-08-05'],['3563433','A','','','','pendente',1,'2026-09-01'],['1','A','','','','executada',1,'2026-10-01']]}})}};
const pole=async(post,activeEnv=poleEnv)=>{const response=await context.pruningConfirmAPI(new Request('https://qa.invalid/api/field/pruning-points?post='+post),activeEnv);return {status:response.status,body:await response.json()};};
assert.deepEqual((await pole('226-3563433')).body,{pole:{post:'3563433',last:'2026-08-05',times:2},updatedAt:'u'});
assert.deepEqual((await pole('42')).body.pole,{post:'42',last:'',times:0});
assert.equal((await pole('')).status,400);
assert.equal((await pole('1',{...poleEnv,CAMPO_USER:undefined})).status,403);
console.log('PASS: última poda e vezes podado por ID do poste, sem expor o restante da base.');
