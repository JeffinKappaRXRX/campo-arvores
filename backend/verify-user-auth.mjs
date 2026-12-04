import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';
const sql=new DatabaseSync(':memory:');for(const file of ['shared-schema.sql','admin-schema.sql','homologacao-schema.sql','user-auth-schema.sql'])sql.exec(await fs.readFile(new URL(file,import.meta.url),'utf8'));sql.exec("INSERT INTO campo_admin_settings VALUES('presence','true','2026-11-01T12:00:00Z')");const btFixture={meta:{mapped:1},byBlock:{RBR322:'SFR-01C9'},byId:{}};sql.prepare("INSERT INTO campo_network_lookup VALUES('bt-feeder','test-revision',?,'2026-11-06T00:00:00Z')").run(Buffer.from(JSON.stringify(btFixture)).toString('base64'));
class Query{constructor(text,args=[]){this.text=text;this.args=args;}bind(...args){return new Query(this.text,args);}async first(){return sql.prepare(this.text).get(...this.args)||null;}async all(){return {results:sql.prepare(this.text).all(...this.args)};}async run(){return {meta:{changes:Number(sql.prepare(this.text).run(...this.args).changes)}};}}
const DB={prepare:s=>new Query(s),withSession(){return this;},async batch(qs){sql.exec('BEGIN');try{const out=[];for(const q of qs)out.push(await q.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};const source=await fs.readFile(new URL('worker.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const env={APP_ORIGIN:'https://team.example',ADMIN_PASSWORD:'private-bootstrap-password',ADMIN_SESSION_SECRET:'s'.repeat(40),LOGIN_GUARD:{get:async()=>0,put:async()=>{}},SHARED_DB:DB};let admin='';let ip='test';async function call(path,body,{cookie='',bearer='',headers={},origin=env.APP_ORIGIN,method=body===undefined?'GET':'POST'}={}){const r=await app.fetch(new Request('https://api.test'+path,{method,headers:{Origin:origin,'CF-Connecting-IP':ip,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)}),env);let data;try{data=await r.clone().json();}catch{data=await r.clone().text();}return {r,status:r.status,data};}
const password='Frase segura teste 2026';for(const path of ['/api/shared/changes','/api/network/manifest','/api/network/bt-feeders','/api/plant/status','/api/drive/status','/api/team/presence/config'])assert.equal((await call(path)).status,401,path+' requires a session');assert.equal((await call('/api/admin/users')).status,403);assert.equal((await call('/api/shared/changes',undefined,{headers:{'Cf-Access-Authenticated-User-Email':'admin@example.com','oai-authenticated-user-email':'admin@example.com'}})).status,401);
for(const path of ['/api/auth/evaluate','/api/auth/complete','/api/auth/keys'])assert.equal((await call(path)).status,410,'OTP is retired');assert.equal(new URL((await call('/api/auth/start')).r.headers.get('Location')).pathname,'/');
admin=(await call('/api/admin/login',{password:env.ADMIN_PASSWORD})).data.token;const root={bearer:admin};assert.equal((await call('/api/access',undefined,root)).data.recoveryAdmin,true);assert.equal((await call('/api/access')).data.recoveryAdmin,false);assert.equal((await call('/api/access',undefined,{bearer:admin+'bad'})).data.recoveryAdmin,false);const add=async(name,email,username,role='inspector',phone='')=>call('/api/admin/users',{name,email,username,password,role,phone,blocked:false},root);
assert.equal((await add('Jefferson','owner@example.com','jefferson','admin')).status,200);assert.equal((await add('Alice','alice@example.com','alice','inspector','(68) 99999-1234')).status,200);assert.equal((await add('Duplicate','other@example.com','alice')).status,400);assert.equal(sql.prepare("SELECT COUNT(*) n FROM campo_users WHERE email='other@example.com'").get().n,0,'username conflict rolls back account creation');assert.equal((await call('/api/admin/users',{name:'Weak',email:'weak@example.com',username:'weak',password:'short',role:'inspector'},root)).status,400);
let users=(await call('/api/admin/users',undefined,root)).data.users,alice=users.find(u=>u.email==='alice@example.com'),owner=users.find(u=>u.email==='owner@example.com');assert.equal(alice.username,'alice');assert.equal(alice.phone,'+5568999991234');assert(!JSON.stringify(users).includes('password_hash'));assert(!JSON.stringify(users).includes('salt'));assert.equal((await call('/api/admin/users',{...owner,blocked:true},root)).status,409);const credential=sql.prepare('SELECT * FROM campo_user_credentials WHERE user_id=?').get(alice.id);assert.notEqual(credential.password_hash,password);assert(credential.salt);
async function login(username,pw=password){ip=crypto.randomUUID();const result=await call('/api/auth/login',{username,password:pw});assert.equal(result.status,200,JSON.stringify(result.data));const cookie=result.r.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-session='));assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);assert.match(cookie,/Max-Age=34560000/);return cookie.split(';')[0];}
assert.equal((await call('/api/auth/login',{username:'alice',password:'wrong'})).status,401);assert.deepEqual((await call('/api/auth/login',{username:'missing',password:'wrong'})).data,(await call('/api/auth/login',{username:'alice',password:'wrong'})).data,'unknown and incorrect credentials have same response');assert.equal((await call('/api/auth/login',{username:'alice',password},{origin:'https://evil.test'})).status,403);
const cookie=await login('ALICE');
{
const inspector={cookie};
assert.equal((await call('/api/access',undefined,inspector)).data.recoveryAdmin,false);
await add('Bruno','bruno@example.com','bruno');const other={cookie:await login('BRUNO')};
assert.deepEqual((await call('/api/routes',undefined,inspector)).data.routes,[]);
const route={id:'test-route',name:'Piloto',assignee:alice.id,locality:'Rio Branco',feeder:'TAN-01I9',zone:'URBANO',section:'1',
 spans:[{id:'2580',metres:178.78,line:[[-67.81,-9.97],[-67.809,-9.97]]}]};
assert.equal((await call('/api/routes',route,inspector)).status,403);
const created=await call('/api/routes',route,root);assert.equal(created.status,201,JSON.stringify(created.data));
assert.equal((await call('/api/routes',route,root)).status,200);
assert.equal((await call('/api/routes',{...route,name:'Duplicata'},root)).status,409);
assert.equal((await call('/api/routes',undefined,inspector)).data.routes.length,1);
assert.equal((await call('/api/routes',undefined,other)).data.routes.length,0);
assert.equal((await call('/api/routes?mine=1',undefined,root)).status,403);
const visit={id:'test-visit',routeId:route.id,startedAt:'2026-11-17T15:00:00Z',endedAt:'2026-11-17T15:20:00Z',ranges:[{spanId:'2580',start:0,end:5000}]};
assert.equal((await call('/api/routes/visit',visit,other)).status,404);
assert.equal((await call('/api/routes/visit',{...visit,ranges:[{spanId:'unknown',start:0,end:5000}]},inspector)).status,400);
assert.equal((await call('/api/routes/visit',visit,inspector)).status,200);
assert.equal((await call('/api/routes/visit',visit,inspector)).status,200);
assert.equal((await call('/api/routes/visit',{...visit,ranges:[{spanId:'2580',start:0,end:4000}]},inspector)).status,409);
assert.equal((await call('/api/routes',undefined,root)).data.visits.length,1);
const close={...visit,id:'late-closure',startedAt:'2026-11-25T15:00:00Z',endedAt:'2026-11-25T15:00:00Z',ranges:[],closeRoute:true,reason:'Sem conexão'};
assert.equal((await call('/api/routes/visit',close,other)).status,404);
assert.equal((await call('/api/routes/visit',close,inspector)).status,409,'cannot close with outstanding coverage');
const lateVisit={...visit,id:'late-visit',endedAt:close.endedAt,ranges:[{spanId:'2580',start:5000,end:9000}]};
assert.equal((await call('/api/routes/visit',lateVisit,inspector)).status,200,'a session older than seven days can finish');
assert.equal((await call('/api/routes/visit',lateVisit,inspector)).status,200,'a queued old session can be retried');
assert.equal((await call('/api/routes/visit',close,inspector)).data.code,'route_coverage_below_minimum','90% is not over 90%');
assert.equal((await call('/api/routes/visit',{...lateVisit,id:'over-minimum',ranges:[{spanId:'2580',start:9000,end:9370}]},inspector)).status,200);
const closed=(await call('/api/routes/visit',close,inspector)).data.visit;
assert.equal(closed.closeRoute,true);
assert.equal(closed.day,'2026-11-25');
assert.equal(closed.reason,'Sem conexão');
assert.deepEqual(closed.ranges,[],'acknowledgement does not credit duplicate kilometres');
assert.deepEqual((await call('/api/routes/visit',{...close,id:'other-closure'},inspector)).data.visit,closed);
assert.deepEqual((await call('/api/routes/inspection-check',{ids:['2580']},root)).data.completed,['2580']);
const mixed={id:'mixed-route',name:'T1 e T2',assignee:alice.id,fromNetwork:true,locality:'Rio Branco',zone:'URBANO',spans:[
 {...route.spans[0],id:'2582',locality:'',feeder:'TAN-01I9',section:'1',block:'RBR554'},
 {...route.spans[0],id:'2581',section:'2',feeder:'FLO-01C3',block:'RBR444'}
]};
const mixedResult=await call('/api/routes',mixed,root);
assert.equal(mixedResult.status,201,JSON.stringify(mixedResult.data));
assert.deepEqual(mixedResult.data.route.sections,['1','2']);
assert.equal(mixedResult.data.route.spans[0].locality,'RIO BRANCO');
assert.deepEqual((await call('/api/routes',undefined,inspector)).data.routes.find(r=>r.id===mixed.id).spans.map(s=>s.block),['RBR554','RBR444']);
assert.equal((await call('/api/routes',mixed,root)).status,200);

console.log('PASS API: administração, atribuição, autenticação, privacidade e reenvio idempotente.');
}

assert((await call('/api/auth/status',undefined,{cookie})).data.authenticated);assert.deepEqual((await call('/api/network/bt-feeders',undefined,{cookie})).data,btFixture);assert.equal((await call('/api/admin/users',undefined,{cookie})).status,403);assert.equal((await call('/api/admin/access-requests',undefined,{cookie})).status,403);
const id=crypto.randomUUID(),record={id,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),lat:-9.9,lon:-67.8,inspector:'Mallory',species:'Árvore',photos:[]};const saved=await call('/api/shared/save',{record,actor:'Impersonated',baseVersion:0,operationId:crypto.randomUUID()},{cookie});assert.equal(saved.status,200);assert.equal(saved.data.tree.inspector,'Alice');assert.equal(saved.data.tree.lastEditorUserId,alice.id);
const reducedAgent={cookie,headers:{'User-Agent':'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile Safari/537.36'}};
const pingDevice=device=>call('/api/team/presence/ping',{name:'Fake',active:true,shareLocation:false,device},reducedAgent);
const alicePresence=async()=>(await call('/api/admin/presence',undefined,root)).data.sessions[0];
assert.equal((await pingDevice(null)).status,200);
assert.equal((await alicePresence()).email,'alice@example.com');
assert.deepEqual((await alicePresence()).device,{model:null,system:'Android',version:null});
assert.equal((await pingDevice({platform:'Android',model:'SM-S938B',version:'16.0.0'})).status,200);
assert.deepEqual((await alicePresence()).device,{model:'SM-S938B',system:'Android',version:'16'});
await pingDevice({platform:'Android',model:'<script>',version:'x'});
assert.deepEqual((await alicePresence()).device,{model:'SM-S938B',system:'Android',version:'16'});
assert.equal((await call('/api/admin/presence',undefined,{cookie})).status,403);

assert.equal((await call('/api/admin/users',{...alice,blocked:true},root)).status,200);assert.equal((await call('/api/shared/changes',undefined,{cookie})).status,401);ip=crypto.randomUUID();assert.equal((await call('/api/auth/login',{username:'alice',password})).status,401);alice=(await call('/api/admin/users',undefined,root)).data.users.find(u=>u.id===alice.id);assert.equal((await call('/api/admin/users',{...alice,blocked:false},root)).status,200);assert.equal((await call('/api/shared/changes',undefined,{cookie})).status,401,'unblocking does not resurrect sessions');
const resetCookie=await login('alice');alice=(await call('/api/admin/users',undefined,root)).data.users.find(u=>u.id===alice.id);const resetPassword='Outra frase longa 2026';assert.equal((await call('/api/admin/users',{...alice,password:resetPassword},root)).status,200);assert.equal((await call('/api/shared/changes',undefined,{cookie:resetCookie})).status,401);ip=crypto.randomUUID();assert.equal((await call('/api/auth/login',{username:'alice',password})).status,401);const changedCookie=await login('alice',resetPassword);
assert.equal((await call('/api/auth/password',{currentPassword:'wrong',newPassword:password},{cookie:changedCookie})).status,400);const ownChanged=await call('/api/auth/password',{currentPassword:resetPassword,newPassword:password},{cookie:changedCookie});assert.equal(ownChanged.status,200);assert.equal((await call('/api/shared/changes',undefined,{cookie:changedCookie})).status,401);const ownCookie=ownChanged.r.headers.getSetCookie()[0].split(';')[0];assert((await call('/api/auth/status',undefined,{cookie:ownCookie})).data.authenticated);
await call('/api/admin/users',{action:'revoke',id:alice.id},root);assert.equal((await call('/api/shared/changes',undefined,{cookie:ownCookie})).status,401);
assert.equal((await call('/api/auth/request-access',{name:'New',email:'new@example.com',role:'admin'})).status,202);await call('/api/auth/request-access',{name:'Overwrite',email:'NEW@example.com'});let application=(await call('/api/admin/access-requests',undefined,root)).data.requests[0];assert.equal(application.name,'New');assert.equal(sql.prepare("SELECT COUNT(*) n FROM campo_users WHERE email='new@example.com'").get().n,0);assert.equal((await call('/api/admin/access-requests',{id:application.id,revision:1,action:'approve'},root)).status,400,'approval requires credentials');assert.equal((await call('/api/admin/access-requests',{id:application.id,revision:1,action:'approve',username:'new-user',password},root)).status,200);assert.equal(sql.prepare("SELECT role FROM campo_users WHERE email='new@example.com'").get().role,'inspector');await login('new-user');assert.equal((await call('/api/admin/access-requests',{id:application.id,revision:1,action:'approve',username:'oops',password},root)).status,409);
await call('/api/auth/request-access',{name:'Rejected',email:'rejected@example.com'});application=(await call('/api/admin/access-requests',undefined,root)).data.requests[0];await call('/api/admin/access-requests',{id:application.id,revision:1,action:'reject'},root);await call('/api/auth/request-access',{name:'Try again',email:'rejected@example.com'});assert.equal((await call('/api/admin/access-requests',undefined,root)).data.pending,0);
const ownerCookie=await login('owner@example.com');const ownerAccess=(await call('/api/access',undefined,{cookie:ownerCookie})).data;assert(ownerAccess.admin);assert.equal(ownerAccess.recoveryAdmin,false);assert.equal((await call('/api/auth/logout',{}, {cookie:ownerCookie,origin:'https://evil.test'})).status,403);await call('/api/auth/logout',{}, {cookie:ownerCookie});assert.equal((await call('/api/shared/changes',undefined,{cookie:ownerCookie})).status,401);
// Deleted identities cannot authenticate, and removing an account never removes its inspections.
assert.equal((await call('/api/admin/users',{action:'delete',id:alice.id,revision:alice.revision,confirmation:'EXCLUIR'})).status,403);
users=(await call('/api/admin/users',undefined,root)).data.users;alice=users.find(u=>u.id===alice.id);owner=users.find(u=>u.id===owner.id);
assert.equal((await call('/api/admin/users',{action:'delete',id:owner.id,revision:owner.revision,confirmation:'EXCLUIR'},root)).status,409,'last administrator cannot be deleted');
assert.equal((await call('/api/admin/users',{action:'delete',id:alice.id,revision:alice.revision,confirmation:'wrong'},root)).status,400);
assert.equal((await call('/api/admin/users',{action:'delete',id:alice.id,revision:0,confirmation:'EXCLUIR'},root)).status,409);
const beforeDeleteCookie=await login('alice');assert.equal((await call('/api/admin/users',{action:'delete',id:alice.id,revision:alice.revision,confirmation:'EXCLUIR'},root)).status,200);
assert.equal((await call('/api/auth/status',undefined,{cookie:beforeDeleteCookie})).data.authenticated,false);ip=crypto.randomUUID();assert.equal((await call('/api/auth/login',{username:'alice',password})).status,401);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM campo_user_credentials WHERE user_id=?').get(alice.id).n,0);assert.equal(sql.prepare('SELECT count(*) n FROM shared_trees').get().n,1);
alice=(await call('/api/admin/users',undefined,root)).data.users.find(u=>u.id===alice.id);assert(alice.deleted_at);assert.equal((await call('/api/admin/users',{...alice,blocked:false,username:'alice',password},root)).status,409,'normal editing cannot revive a deleted identity');
assert.equal((await call('/api/admin/users',{...alice,action:'restore',blocked:false,username:'alice',password},root)).status,200);assert.equal((await call('/api/auth/status',undefined,{cookie:beforeDeleteCookie})).data.authenticated,false);
const rememberedCookie=await login('alice');sql.prepare('UPDATE campo_user_sessions SET expires_at=1').run();assert.equal((await call('/api/auth/status',undefined,{cookie:rememberedCookie})).data.authenticated,true,'server keeps sessions until explicit revocation; cookie lifetime is browser-managed');
assert.equal((await call('/api/admin/access-requests?summary=1',undefined,{cookie:rememberedCookie})).status,403);const summary=(await call('/api/admin/access-requests?summary=1',undefined,root)).data;assert.equal(summary.pending,0);assert(!('requests' in summary),'lightweight notification polling does not return identity lists');
ip='rate-test';for(let i=0;i<10;i++)assert.equal((await call('/api/auth/login',{username:'rate-test',password:'wrong'})).status,401);assert.equal((await call('/api/auth/login',{username:'rate-test',password:'wrong'})).status,429);
assert.equal(sql.prepare('SELECT count(*) n FROM shared_trees').get().n,1);console.log('PASS password authentication: salted/peppered hashing, no plaintext/hash exposure, persistent HttpOnly session, default deny, OTP retired, roles, identity, atomic duplicate rollback, account blocking, password reset/change, revocation, CSRF, rate limits and request approval. Deletion/restoration/last-admin safeguards, persistent session after nominal lease and lightweight private notification counts. Memory database only.');
