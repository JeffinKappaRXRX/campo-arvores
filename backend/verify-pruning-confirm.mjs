import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {replacePruningModule} from './build-pruning-confirm.mjs';

const sql=new DatabaseSync(':memory:');
for(const file of ['shared-schema.sql','vera-schema.sql','homologacao-schema.sql'])
 sql.exec(await fs.readFile(new URL(file,import.meta.url),'utf8'));
class Statement{
 constructor(query,args=[]){this.query=query;this.args=args;}
 bind(...args){return new Statement(this.query,args);}
 async all(){return {results:sql.prepare(this.query).all(...this.args)};}
 async first(){return sql.prepare(this.query).get(...this.args);}
 async run(){return sql.prepare(this.query).run(...this.args);}
}
const db={prepare:query=>new Statement(query),async batch(statements){
 sql.exec('BEGIN');
 try{for(const s of statements)await s.run();sql.exec('COMMIT');}
 catch(error){sql.exec('ROLLBACK');throw error;}
}};
const pruning=await fs.readFile(new URL('./pruning-confirm.js',import.meta.url),'utf8');
const smoke='// before\n// O inspetor recebe só os pontos de poda\nasync function pruningConfirmAPI(request,env){}\n\nconst CENTRAL_NAME="preserved";';
assert(replacePruningModule(smoke,pruning).startsWith('// before\n'+pruning.trimEnd()));
assert(replacePruningModule(smoke,pruning).endsWith('\nconst CENTRAL_NAME="preserved";'));
assert.throws(()=>replacePruningModule('// incorrect source',pruning),/não foi encontrada/);
const context=vm.createContext({URL,Response,
 sharedId:id=>typeof id==='string'&&/^[\w-]{1,100}$/.test(id),
 sharedError:(message,status=400)=>Object.assign(Error(message),{status}),
 sharedBody:r=>r.json(),adminDb:async()=>db,json:(data,status=200)=>Response.json(data,{status}),isAdministrator:()=>false,
 CampoVeraProgress:{pruningPostId:value=>String(value??'').trim().replace(/^226\s*-\s*/,'').replace(/\.0+$/,'').replace(/^0+/,'')},
 VERA_PROGRESS_PRUNING:'dataset'
});
vm.runInContext(pruning,context);
const env={CAMPO_USER:{id:'qa',name:'Inspetor de teste'},LOGIN_GUARD:{getWithMetadata:async()=>({value:{rows:[['3563433','RBR','CH1','1','U','pendente',3,'',-9.97,-67.81]]}})}};
const call=async (id,treeIds,trees=treeIds?.length,activeEnv=env)=>{
 const response=await context.pruningConfirmAPI(new Request('https://qa.invalid/api/field/pruning-answer',{
  method:'POST',body:JSON.stringify({id,post:'3563433',answer:'existe',trees,treeIds})}),activeEnv);
 return {status:response.status,body:await response.json()};
};
const insert=(id,pole,deleted=0)=>sql.prepare('INSERT INTO shared_trees(id,data,version,deleted,updated_at,last_op,actor) VALUES(?,?,1,?,?,?,?)')
 .run(id,JSON.stringify({id,pole}),deleted,'2026-12-22','op-'+id,'qa');
insert('tree-local','226-03563433');
insert('tree-near','6642851');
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
console.log('PASS: regras de vínculo, idempotência, VERA, fila offline e respostas antigas.');
