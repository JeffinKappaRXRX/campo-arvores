import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {DatabaseSync}from 'node:sqlite';
const sql=new DatabaseSync(':memory:');for(const file of ['shared-schema.sql','admin-schema.sql','homologacao-schema.sql','user-auth-schema.sql'])sql.exec(await fs.readFile(new URL(file,import.meta.url),'utf8'));
class Query{constructor(text,args=[]){this.text=text;this.args=args;}bind(...a){return new Query(this.text,a);}async first(){return sql.prepare(this.text).get(...this.args)||null;}async all(){return {results:sql.prepare(this.text).all(...this.args)};}async run(){return {meta:{changes:Number(sql.prepare(this.text).run(...this.args).changes)}};}}
const DB={prepare:s=>new Query(s),withSession(){return this;},async batch(qs){sql.exec('BEGIN');try{const out=[];for(const q of qs)out.push(await q.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const source=await fs.readFile(new URL('worker.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

const rows=[
 ['226-1001','AL-1','CH1','1','URBANO','executada',3,'2025-03-01',-9.9000,-67.8000,'OS-1'],
 ['226-1001','AL-1','CH1','1','URBANO','pendente',5,'2025-06-01',-9.9000,-67.8000,'OS-2'],
 ['226-1002','AL-1','CH1','1','URBANO','executada',2,'2025-03-01',-9.9001,-67.8010,'OS-3'],
 ['226-2001','AL-9','CH9','2','RURAL','executada',4,'2025-03-01',-9.5000,-67.5000,'OS-4']
];
const kv={get:async()=>0,put:async()=>{},getWithMetadata:async key=>key==='arbora:vera-progress:pruning-v1'?{value:{version:1,file:{name:'mo.xlsx'},rows},metadata:{updatedAt:'2026-12-01T00:00:00Z'}}:{value:null,metadata:null}};
const env={APP_ORIGIN:'https://team.example',ADMIN_PASSWORD:'private-bootstrap-password',ADMIN_SESSION_SECRET:'s'.repeat(40),LOGIN_GUARD:kv,SHARED_DB:DB};
async function call(path,body,{cookie='',bearer=''}={}){const response=await app.fetch(new Request('https://api.test'+path,{method:body===undefined?'GET':'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);return {response,status:response.status,data:await response.clone().json()};}
const root=await call('/api/admin/login',{password:env.ADMIN_PASSWORD}),auth={cookie:root.response.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-admin-recovery=')).split(';')[0]};
assert.equal((await call('/api/admin/users',{name:'Moto Um',email:'m1@test.example',username:'moto1',password:'Individual-password-2026',role:'inspector',blocked:false},auth)).status,200);
const login=await call('/api/auth/login',{username:'moto1',password:'Individual-password-2026'}),moto={cookie:login.response.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-session=')).split(';')[0]};
const me=sql.prepare("SELECT id FROM campo_users WHERE email='m1@test.example'").get().id;
// sem login não lê; sem rota não há pontos
assert.equal((await call('/api/field/pruning-points')).status,401);
let r=await call('/api/field/pruning-points',undefined,moto);assert.equal(r.status,200,JSON.stringify(r.data));assert.deepEqual(r.data.points,[]);
// rota com o poste 1001 no vão e o 1002 perto da linha (≈ 20 m); o 2001 fica fora
for(const sqlText of ['CREATE TABLE IF NOT EXISTS campo_routes (id TEXT PRIMARY KEY, assignee TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL)'])sql.exec(sqlText);
const route={id:'rota-teste-1',name:'Rota teste',assignee:me,spans:[{id:'v1',metres:120,line:[[-67.8,-9.9],[-67.8011,-9.8999]],poles:['1001','9999']}],createdAt:'2026-12-16T10:00:00Z'};
sql.prepare('INSERT INTO campo_routes(id,assignee,data,created_at) VALUES(?,?,?,?)').run(route.id,me,JSON.stringify(route),route.createdAt);
r=await call('/api/field/pruning-points',undefined,moto);assert.equal(r.status,200,JSON.stringify(r.data));
const byPost=Object.fromEntries(r.data.points.map(p=>[p.post,p]));
assert.deepEqual(Object.keys(byPost).sort(),['1001','1002']);assert.equal(byPost['1001'].mo,5);assert.equal(byPost['1001'].how,'poste');assert.equal(byPost['1002'].how,'linha');assert.equal(byPost['1001'].answer,null);
// respostas: não existe sem GPS perto é recusado; com GPS no local vale; não verificado exige motivo
assert.equal((await call('/api/field/pruning-answer',{id:'resp-00000001',post:'1002',answer:'nao_existe',lat:-9.91,lon:-67.8,accuracy:5},moto)).status,422);
assert.equal((await call('/api/field/pruning-answer',{id:'resp-00000002',post:'1002',answer:'nao_existe',lat:-9.9001,lon:-67.8010,accuracy:8,routeId:'rota-teste-1'},moto)).status,201);
assert.equal((await call('/api/field/pruning-answer',{id:'resp-00000003',post:'1001',answer:'nao_verificado',reason:''},moto)).status,400);
assert.equal((await call('/api/field/pruning-answer',{id:'resp-00000004',post:'1001',answer:'existe',trees:3},moto)).status,201);
assert.equal((await call('/api/field/pruning-answer',{id:'resp-00000004',post:'1001',answer:'existe',trees:3},moto)).status,201,'reenvio é idempotente');
assert.equal((await call('/api/field/pruning-answer',{id:'resp-00000005',post:'7777',answer:'existe'},moto)).status,404);
r=await call('/api/field/pruning-points',undefined,moto);const after=Object.fromEntries(r.data.points.map(p=>[p.post,p]));
assert.equal(after['1002'].answer.answer,'nao_existe');assert.equal(after['1001'].answer.trees,3);assert.equal(after['1001'].answer.actorName,'Moto Um');
// gestão lê tudo; inspetor não lê o painel
assert.equal((await call('/api/vera/pruning-answers',undefined,moto)).status,403);
const g=await call('/api/vera/pruning-answers',undefined,auth);assert.equal(g.status,200,JSON.stringify(g.data));
assert.equal(g.data.answers.length,2);assert.equal(g.data.routes[0].assigneeName,'Moto Um');assert.equal(g.data.routes[0].closed,false);
assert.deepEqual(Object.fromEntries(g.data.routePosts)['1001'],['rota-teste-1']);
console.log('PASS confirmação dos pontos de poda: rota → pontos esperados, respostas com prova de GPS, idempotência e painel da gestão');
