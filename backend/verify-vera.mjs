import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {DatabaseSync}from 'node:sqlite';
const sql=new DatabaseSync(':memory:');for(const file of ['shared-schema.sql','admin-schema.sql','homologacao-schema.sql','user-auth-schema.sql'])sql.exec(await fs.readFile(new URL(file,import.meta.url),'utf8'));
class Query{constructor(text,args=[]){this.text=text;this.args=args;}bind(...a){return new Query(this.text,a);}async first(){return sql.prepare(this.text).get(...this.args)||null;}async all(){return {results:sql.prepare(this.text).all(...this.args)};}async run(){return {meta:{changes:Number(sql.prepare(this.text).run(...this.args).changes)}};}}
const DB={prepare:s=>new Query(s),withSession(){return this;},async batch(qs){sql.exec('BEGIN');try{const out=[];for(const q of qs)out.push(await q.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const source=await fs.readFile(new URL('worker.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const token='t'.repeat(40),env={APP_ORIGIN:'https://team.example',ADMIN_PASSWORD:'private-bootstrap-password',ADMIN_SESSION_SECRET:'s'.repeat(40),LOGIN_GUARD:{get:async()=>0,put:async()=>{}},SHARED_DB:DB,VERA_SYNC_TOKEN:token,GOOGLE_SCRIPT_URL:'https://script.google.com/macros/s/test/exec'};
async function call(path,body,{cookie='',bearer=''}={}){const response=await app.fetch(new Request('https://api.test'+path,{method:body===undefined?'GET':'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);return {response,status:response.status,data:await response.clone().json()};}
const sync=(body,bearer=token)=>call('/api/vera/sync',body,{bearer});
const root=await call('/api/admin/login',{password:env.ADMIN_PASSWORD}),auth={cookie:root.response.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-admin-recovery=')).split(';')[0]};
// Antes do schema: painel continua de pé e o envio explica o que falta.
assert.deepEqual((await call('/api/vera/trees',undefined,auth)).data.trees,[]);assert.equal((await sync({action:'rows',generation:'gen-00001',rows:[{id:'1',data:{}}]})).status,503);
sql.exec(await fs.readFile(new URL('vera-schema.sql',import.meta.url),'utf8'));
// Ninguém lê nem escreve sem credencial; inspetor não lê; token errado não escreve.
assert.equal((await call('/api/vera/trees')).status,401);assert.equal((await sync({action:'thumb-ids'},'x'.repeat(40))).status,401);assert.equal((await sync({action:'thumb-ids'},'')).status,401);
const add=await call('/api/admin/users',{name:'i',email:'i@test.example',username:'inspetor',password:'Individual-password-2026',role:'inspector',blocked:false},auth);assert.equal(add.status,200);const login=await call('/api/auth/login',{username:'inspetor',password:'Individual-password-2026'}),inspector={cookie:login.response.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-session=')).split(';')[0]};assert.equal((await call('/api/vera/trees',undefined,inspector)).status,403);assert.equal((await call('/api/vera/photo?id=1',undefined,inspector)).status,403);
// O token de envio não dá leitura: serve só para a rota de envio.
assert.equal((await call('/api/vera/trees',undefined,{bearer:token})).status,401);
// Validações.
assert.equal((await sync({action:'rows',generation:'../bad',rows:[{id:'1',data:{}}]})).status,400);assert.equal((await sync({action:'rows',generation:'gen-00001',rows:[{id:"1' OR 1",data:{}}]})).status,400);assert.equal((await sync({action:'thumbs',items:[{id:'1',image:'javascript:alert(1)'}]})).status,400);assert.equal((await sync({action:'nope'})).status,400);
// Geração 1 completa.
assert.equal((await sync({action:'rows',generation:'gen-00001',rows:[{id:'1',data:{classe:'CRÍTICO'}},{id:'2',data:{classe:'ALTO'}}]})).status,200);
assert.equal((await sync({action:'commit',generation:'gen-00001',total:3})).status,409,'envio incompleto não publica');assert.deepEqual((await call('/api/vera/trees',undefined,auth)).data.trees,[]);
assert.equal((await sync({action:'commit',generation:'gen-00001',total:2})).status,200);let d=(await call('/api/vera/trees',undefined,auth)).data;assert.equal(d.total,2);assert.equal(d.trees.find(t=>t.id==='1').classe,'CRÍTICO');assert.equal((await call('/api/vera/trees?since=gen-00001',undefined,auth)).data.unchanged,true);assert.equal((await call('/api/vera/meta',undefined,auth)).data.total,2);
assert.equal((await sync({action:'thumbs',items:[{id:'1',image:'data:image/jpeg;base64,/9j/AA=='},{id:'2',image:'data:image/jpeg;base64,/9j/AB=='}]})).status,200);assert.deepEqual((await sync({action:'thumb-ids'})).data.ids.sort(),['1','2']);assert.equal((await call('/api/vera/photo?id=1',undefined,auth)).data.image,'data:image/jpeg;base64,/9j/AA==');assert.equal((await call('/api/vera/photo?id=9',undefined,auth)).status,404);
// Geração 2: durante o envio o painel segue na anterior; no commit troca, remove o que saiu e a miniatura órfã.
await sync({action:'rows',generation:'gen-00002',rows:[{id:'1',data:{classe:'ALTO',especies:'Manga',alimentador:'TAN-01I2',trecho:'T1',distMT:1.25,data:'26/08/2025',urlPasta:'https://example.com/pasta',lat:-9.9,lon:-67.8,coordOriginal:'-9,6; -67,1'}}]});d=(await call('/api/vera/trees',undefined,auth)).data;assert.equal(d.generation,'gen-00001');assert.equal(d.total,2);
await sync({action:'commit',generation:'gen-00002',total:1,referencia:{clientesMax:7000,alimentadores:{'TAN-01I2':{clientes:2000,trecho:'T1',vendaval:'Não'}}}});assert.equal((await call('/api/vera/trees',undefined,auth)).data.referencia.alimentadores['TAN-01I2'].clientes,2000);
const addLive=(id,labelled)=>{sql.prepare('INSERT INTO shared_trees(id,data,version,updated_at,last_op,actor) VALUES(?,?,1,?,?,?)').run(id,JSON.stringify({id,species:'Oiti',height:12,mtDistance:.2,lat:-9.9,lon:-67.8,feeder:'TAN-01I2',photos:[{id:'p',original:'data:image/jpeg;base64,AAAA'}],createdAt:'2026-11-02T12:00:00Z',updatedAt:'2026-11-02T12:00:00Z',inspector:'Alice'}),'2026-11-02T12:00:00Z','op-'+id,'Alice');if(labelled)sql.prepare("INSERT INTO campo_record_labels(tree_id,classification,revision,updated_at,actor) VALUES(?,?,1,?,?)").run(id,labelled,'2026-11-02T12:00:00Z','admin');};addLive('campo-1');addLive('campo-teste','homologacao');const live=await call('/api/vera/live',undefined,auth);assert.equal(live.status,200,JSON.stringify(live.data));assert.deepEqual(live.data.records.map(r=>r.id),['campo-1'],'homologação fica fora da prévia de risco');assert(!JSON.stringify(live.data).includes('AAAA'),'prévia não carrega fotos');assert.equal(live.data.records[0].mtDistance,.2);assert.equal((await call('/api/vera/live',undefined,inspector)).status,403);const review=(body,who=auth)=>call('/api/vera/review',body,who);assert.equal((await review({id:'campo-1',verificacao:'CONFIRMADA'},inspector)).status,403,'inspetor não confere');assert.equal((await review({id:'campo-1',verificacao:'CONFIRMADA'},{})).status,401);assert.equal((await review({id:'campo-1',verificacao:'QUALQUER'})).status,400);assert.equal((await review({id:"x' OR 1",verificacao:'CONFIRMADA'})).status,400);const before=sql.prepare('SELECT data FROM shared_trees WHERE id=?').get('campo-1').data;assert.equal((await review({id:'campo-1',verificacao:'CONFIRMADA',obs:'copa na rede'})).status,200);let reviewed=(await call('/api/vera/live',undefined,auth)).data.records[0];assert.equal(reviewed.review.verificacao,'CONFIRMADA');assert.equal(reviewed.review.obs,'copa na rede');assert.equal(sql.prepare('SELECT data FROM shared_trees WHERE id=?').get('campo-1').data,before,'conferência não altera o cadastro do campo');const stamp=(await call('/api/vera/meta',undefined,auth)).data.reviews;assert.match(stamp,/^1:/);assert.equal((await review({id:'campo-1',verificacao:''})).status,200);assert.equal((await call('/api/vera/live',undefined,auth)).data.records[0].review,null);assert.equal((await call('/api/vera/trees',undefined,{bearer:token})).status,401);sql.exec('DELETE FROM campo_record_labels');sql.exec('DELETE FROM shared_trees');d=(await call('/api/vera/trees',undefined,auth)).data;assert.equal(d.generation,'gen-00002');assert.deepEqual(d.trees.map(t=>[t.id,t.classe]),[['1','ALTO']]);assert.deepEqual((await sync({action:'thumb-ids'})).data.ids,['1']);assert.equal(sql.prepare('SELECT COUNT(*) n FROM vera_trees').get().n,1);
// Inspetor vê o mapa da base com login, sem clientes; a planilha lê o campo só com o token.
assert.equal((await call('/api/vera/field')).status,401);let campo=await call('/api/vera/field',undefined,inspector);assert.equal(campo.status,200);assert.equal(campo.data.trees.length,1);assert.equal(campo.data.trees[0].classe,'ALTO');assert.equal(campo.data.trees[0].clientes,undefined);assert.equal((await call('/api/vera/field?since=gen-00002',undefined,inspector)).data.unchanged,true);assert.equal((await call('/api/vera/field',{},inspector)).status,405);assert.equal((await call('/api/vera/field-photo?id=1',undefined,inspector)).status,200);assert.equal((await call('/api/vera/field-photo?id=2',undefined,inspector)).status,404);assert.equal((await call('/api/vera/field-photo?id=1-2',undefined,inspector)).status,200,'árvore 2 usa a foto do registro');assert.equal((await call('/api/vera/photo?id=1-3',undefined,auth)).status,200);
assert.equal((await sync({action:'field-export'},'x'.repeat(40))).status,401);assert.equal((await sync({action:'field-photo',id:"1' OR 1",asset:'a'})).status,400);
sql.prepare('INSERT INTO shared_trees(id,data,version,updated_at,last_op,actor) VALUES(?,?,1,?,?,?)').run('vera-1',JSON.stringify({id:'vera-1',externalId:'1',species:'Oiti',height:12,mt:true,mtDistance:.2,lat:-9.9,lon:-67.8,feeder:'TAN-01I2',photos:[{id:'p',assetId:'a1'}],createdAt:'2026-11-02T12:00:00Z',updatedAt:'2026-11-02T12:00:00Z'}),'2026-11-02T12:00:00Z','op-export','Inspetor');sql.prepare('INSERT INTO shared_photos(tree_id,asset_id,image) VALUES(?,?,?)').run('vera-1','a1','data:image/jpeg;base64,/9j/AA==');
const exportado=(await sync({action:'field-export'})).data;assert.equal(exportado.records.length,1);assert.equal(exportado.records[0].externalId,'1');assert.deepEqual(exportado.records[0].photos,['a1']);assert.equal(exportado.records[0].mtDistance,.2);assert.deepEqual(exportado.deleted,[]);assert.equal((await sync({action:'field-photo',id:'vera-1',asset:'a1'})).data.image,'data:image/jpeg;base64,/9j/AA==');assert.equal((await sync({action:'field-photo',id:'vera-1',asset:'outra'})).status,404);
const park=(query='')=>call('/api/control/export?scope=park&format=package&distanceUnit=cm'+query,undefined,auth);
const putCoordinates=(lat,lon)=>{
 const record=JSON.parse(sql.prepare("SELECT data FROM shared_trees WHERE id='vera-1'").get().data);
 sql.prepare("UPDATE shared_trees SET data=? WHERE id='vera-1'").run(JSON.stringify({...record,lat,lon}));
};
putCoordinates(-9.95,null);
assert.deepEqual((await park()).data.rows[0].values.slice(2,4),[-67.8,-9.9],
 'a partial field position keeps the complete corrected VERA pair');
putCoordinates('-9,9123456','-67,8123456');
const combined=await park();
assert.equal(combined.status,200);
assert.deepEqual(combined.data.rows.map(row=>row.id),['vera-1'],'correção em campo substitui a árvore histórica');
const [updated]=combined.data.rows;
assert.equal(updated.values[1],'Oiti');
assert.deepEqual(updated.values.slice(2,4),[-67.8123456,-9.9123456],
 'the ZIP manifest carries the current corrected longitude and latitude as numbers');
assert.equal(updated.values[5],'26/08/2025');
assert.equal(updated.values[8],20);
assert.equal(updated.values[10],'https://example.com/pasta');
assert.deepEqual(updated.photos.map(p=>p.asset||p.veraId),['a1','1']);
const photo=await call('/api/control/export/photos',{photos:[{id:'vera-1',veraId:'1'}]},auth);
assert.equal(photo.status,200);
assert.equal(photo.data.photos[0].veraId,'1');
addLive('campo-agora');
assert.equal((await park()).data.rows.length,2,'next export reads a newly synchronized field record');
const optional=(await park('&idMode=pole&column=treeId&column=span&column=treeId')).data;
assert.deepEqual(optional.headers.slice(17),['ID DO VAO','ID DA ARVORE']);
assert.deepEqual(Object.fromEntries(optional.rows.map(row=>[row.id,row.values.at(-1)])),{'vera-1':'1','campo-agora':'campo-agora'});
const onlyId=(await park('&idMode=empty&column=treeId')).data;
assert.deepEqual(onlyId.headers.slice(17),['ID DA ARVORE']);
assert(onlyId.rows.every(row=>row.values[0]===''),'coluna ID do template permanece vazia');
assert.equal((await park('&column=unknown')).status,400);
const allColumns='&column=treeId&column=span&column=key&column=street&column=municipality&column=perimeter&column=photoLink';
const extras=(await park(allColumns)).data;
assert.deepEqual(extras.headers.slice(17),['ID DO VAO','CHAVE','LOGRADOURO','MUNICIPIO','PERIMETRO','LINK DA FOTO','ID DA ARVORE']);
const extraCsv=await app.fetch(new Request('https://api.test/api/control/export?scope=park&idMode=empty'+allColumns,{headers:{Origin:env.APP_ORIGIN,Cookie:auth.cookie}}),env);
const [extraHeaders,...extraRows]=(await extraCsv.text()).trimEnd().split('\r\n');
assert.equal(extraHeaders,extras.headers.join(';'));
assert(extraRows.some(row=>row.endsWith(';campo-agora')));
assert.deepEqual(extraRows.find(row=>row.endsWith(';1')).split(';').slice(2,4),['-67.8123456','-9.9123456'],
 'plain CSV uses the same pair as the ZIP');
const saved=JSON.parse(sql.prepare("SELECT data FROM shared_trees WHERE id='campo-agora'").get().data);
sql.prepare("UPDATE shared_trees SET data=? WHERE id='campo-agora'").run(JSON.stringify({
 ...saved,position:'Abaixo da rede',poda:'sim',projection:'nao',grouped:'',treeSite:'privado',spanNetwork:'mt',os:'00001234',circ:'35',
 pole:'P1',mt:true,bt:false,at:false,noNetwork:false,poleAudit:{pole:'P1',expected:['mt','bt'],absent:['bt']}
}));
const formColumns=['inspector','poda','position','projection','grouped','treeSite','spanNetwork','os','mt','bt','at','noNetwork','mtAbsent','btAbsent','atAbsent'].map(column=>'&column='+column).join('');
const formPackage=(await park(formColumns)).data;
const formValues=formPackage.rows.find(row=>row.id==='campo-agora').values.slice(17);
assert.deepEqual(formValues,['Alice','Sim','Abaixo da rede','Não','','Privado','MT','00001234','Sim','Não','Não','Não','Não','Sim','']);
assert.equal(formPackage.rows.find(row=>row.id==='vera-1').values[formPackage.headers.indexOf('NECESSITA DE PODA?')],'');
assert.equal(formPackage.rows.find(row=>row.id==='vera-1').values[formPackage.headers.indexOf('REDE AT PRESENTE')],'');
const formCsv=await app.fetch(new Request('https://api.test/api/control/export?scope=park'+formColumns,{headers:{Origin:env.APP_ORIGIN,Cookie:auth.cookie}}),env);
const formLines=(await formCsv.text()).trimEnd().split('\r\n');
assert.equal(formLines[0],formPackage.headers.join(';'));
assert(formLines.some(line=>line.endsWith(';'+formValues.join(';'))));
const fieldOnly=JSON.parse(sql.prepare("SELECT data FROM shared_trees WHERE id='campo-agora'").get().data);
sql.prepare("UPDATE shared_trees SET data=? WHERE id='campo-agora'").run(JSON.stringify({...fieldOnly,lon:''}));
assert.deepEqual((await park()).data.rows.find(row=>row.id==='campo-agora').values.slice(2,4),['',''],
 'incomplete coordinates without a historical pair leave both cells empty');
assert.deepEqual((await park('&park.origem='+encodeURIComponent('Campo (prévia)'))).data.rows.map(row=>row.id),['campo-agora']);
assert.deepEqual((await park('&park.trecho=T1&parkQuery=1')).data.rows.map(row=>row.id),['vera-1','campo-agora']);
assert.equal((await park('&park.especie=Manga')).data.rows.length,0);
assert.deepEqual((await park('&from=2025-08-26&to=2025-08-26')).data.rows.map(row=>row.id),['vera-1']);
assert.equal((await call('/api/control/export?scope=park&format=package',undefined,inspector)).status,403);
sql.exec("DELETE FROM shared_trees WHERE id='campo-agora'");
sql.exec("UPDATE shared_trees SET deleted=1 WHERE id='vera-1'");assert.deepEqual((await sync({action:'field-export'})).data.deleted,['vera-1']);assert.equal((await park()).data.rows.length,0,'deleted tree disappears from the park export');sql.exec("DELETE FROM shared_photos;DELETE FROM shared_trees;");
// As inspeções do campo não são tocadas.
assert.equal(sql.prepare('SELECT COUNT(*) n FROM shared_trees').get().n,0);
// Reproduce the reported park size and verify that the very next export sees the new row.
const historicalRows=sql.prepare('INSERT INTO vera_trees(generation,id,data) VALUES(?,?,?)');
const scaleGeneration='gen-00002',historicalCount=3477;
for(let index=2;index<=historicalCount;index++){
 const id=String(index);
 historicalRows.run(scaleGeneration,id,JSON.stringify({id,especies:'Manga',alimentador:'AAL-01C7',trecho:'T1',lat:-9.9,lon:-67.8}));
}
for(let index=0;index<203;index++)addLive('campo-export-'+index);
const csv=async(query='')=>{
 const response=await app.fetch(new Request('https://api.test/api/control/export?scope=park'+query,{headers:{Origin:env.APP_ORIGIN,Cookie:auth.cookie}}),env);
 assert.equal(response.status,200);
 const rows=Number(response.headers.get('X-Campo-Record-Count'));
 assert.equal((await response.text()).trimEnd().split('\r\n').length,rows+1);
 return rows;
};
assert.equal(await csv(),3680);
assert.equal(await csv('&park.alimentador=AAL-01C7'),3476);
assert.equal((await park()).data.rows.length,3680);
addLive('campo-export-novo');
assert.equal(await csv(),3681);
assert.equal(await csv('&park.alimentador=TAN-01I2'),205);
assert.equal((await park('&park.alimentador=TAN-01I2')).data.rows.length,205);
const dataStore=new Map();
env.LOGIN_GUARD={
 async get(key,type){const saved=dataStore.get(key);return type==='json'&&saved?JSON.parse(saved.value):saved?.value??null;},
 async getWithMetadata(key,type){const saved=dataStore.get(key);return {value:saved?(type==='json'?JSON.parse(saved.value):type==='stream'?new Response(saved.value).body:saved.value):null,metadata:saved?.metadata??null};},
 async put(key,value,{metadata}={}){dataStore.set(key,{value,metadata});}
};
const file={name:'VERA teste.xlsx',modified:'2026-11-26T12:00:00Z'};
const territorial={version:2,file,ids:['1'],metres:[800],groupIds:[0],groups:[['TAN-01I2','1','RBR111','URBANO','RIO BRANCO']]};
const sgmEndpoint='/api/vera/progress?dataset=sgm',sgmFixture={version:1,catalog:'teste',files:[
 {...file,name:'SGM OS EXEC.txt'},{...file,name:'SGM OS.txt'}
],coverage:[],orders:[]};
assert.equal((await call(sgmEndpoint,sgmFixture,inspector)).status,403);
assert.equal((await call(sgmEndpoint,{...sgmFixture,files:[]},auth)).status,400);
assert.equal((await call(sgmEndpoint,sgmFixture,auth)).status,200);
assert.deepEqual((await call('/api/vera/progress',undefined,auth)).data.sgm,sgmFixture);
assert.equal((await call(sgmEndpoint,{...sgmFixture,files:sgmFixture.files.map(entry=>({...entry,modified:'2026-11-25T12:00:00Z'}))},auth)).status,409);
assert.equal((await call('/api/vera/progress?dataset=park',territorial,auth)).status,200);
const pruning={version:1,file,rows:[['226-1','TAN-01I2','RBR111','1','URBANO','pendente',8,'',-9.9,-67.8,'OS-1']]};
assert.equal((await call('/api/vera/progress?dataset=pruning',pruning,auth)).status,200);
assert.equal((await call('/api/vera/progress?dataset=pruning',undefined,inspector)).status,403);
assert.deepEqual((await call('/api/vera/progress?dataset=pruning',undefined,auth)).data.rows,pruning.rows);
assert.equal((await call('/api/vera/progress?dataset=pruning',{...pruning,rows:[...pruning.rows,...pruning.rows]},auth)).status,400);
const updateBase=sql.prepare("UPDATE vera_trees SET data=json_set(data,'$.poste',?) WHERE id=?");
updateBase.run('226-0001','1');
function planted(id,pole,deleted=0){
 const date='2026-11-16T12:00:00Z';
 sql.prepare('INSERT INTO shared_trees(id,data,version,deleted,updated_at,last_op,actor) VALUES(?,?,1,?,?,?,?)')
  .run(id,JSON.stringify({id,pole,createdAt:date,updatedAt:date,photos:[]}),deleted,date,'op-'+id,'Inspetor');
}
planted('vera-1','0001');
planted('field-at-1','226-1');
planted('field-deleted','1',1);
planted('field-homologation','1');
sql.prepare("INSERT INTO campo_record_labels(tree_id,classification,revision,updated_at,actor) VALUES('field-homologation','homologacao',1,?,'admin')").run(file.modified);
const countMapped=await call('/api/vera/progress?dataset=pruning-mapped',undefined,auth);
assert.equal(countMapped.status,200);
assert.equal(countMapped.data.complete,true);
assert.deepEqual(countMapped.data.byPost,[['1',2]],'a current version replaces the historical tree and deleted or test data do not count');
assert.equal((await call('/api/vera/progress?dataset=pruning-mapped',undefined,inspector)).status,403);
const assignee=(await call('/api/admin/users',undefined,auth)).data.users.find(user=>user.username==='inspetor').id;
const routeSpan=id=>({id,metres:800,feeder:'TAN-01I2',locality:'RIO BRANCO',block:'RBR111',zone:'URBANO',section:'1',line:[[-67.8,-9.9],[-67.79,-9.89]]});
const route={id:'regular-route',assignee,name:'Teste VERA',fromNetwork:true,spans:[routeSpan('1')]};
const history={version:1,coverage:[['2025-10-18','1',800,'TAN-01I2','RBR111','1','URBANO','OS-1']],trees:[],orders:[]};
assert.equal((await call('/api/vera/progress',history,auth)).status,200);
assert.deepEqual((await call('/api/routes/inspection-check',{ids:['1','2']},auth)).data.completed,['1']);
assert.equal((await call('/api/routes',route,auth)).status,409);
assert.equal((await call('/api/routes',{...route,reinspectionReason:'Conferir trajeto'},auth)).status,400);
const approved={...route,id:'reinspection-route',reinspectionReason:'Conferir trajeto',reinspectionConfirmed:true};
assert.equal((await call('/api/routes',approved,inspector)).status,403);
assert.equal((await call('/api/routes',approved,auth)).status,201);
const normal={...route,spans:[{...routeSpan('2'),locality:'',zone:''}]};
const dispatched=await call('/api/routes',normal,auth);
assert.equal(dispatched.status,201,JSON.stringify(dispatched.data));
assert.equal(dispatched.data.route.locality,'');
assert.equal(dispatched.data.route.zone,'');
assert.equal(dispatched.data.route.phase,5);
const knownZone={...route,id:'mixed-zone',spans:[{...routeSpan('3'),locality:'',zone:''},{...routeSpan('4'),zone:'RURAL'}]};
const mixedZone=await call('/api/routes',knownZone,auth);
assert.equal(mixedZone.status,201,JSON.stringify(mixedZone.data));
assert.equal(mixedZone.data.route.phase,3);
assert.equal(mixedZone.data.route.zone,'RURAL');
assert.equal(mixedZone.data.route.spans[0].zone,'');
const wholeRoute={...route,id:'whole-route',keepCovered:true,spans:[routeSpan('1'),routeSpan('9')]};
const whole=await call('/api/routes',wholeRoute,auth);
assert.equal(whole.status,201,JSON.stringify(whole.data));
assert.deepEqual(whole.data.route.spans.map(span=>span.id),['1','9']);
assert.equal(whole.data.route.pendingAtDispatchMetres,800);
assert.deepEqual(whole.data.route.coveredBefore,[{spanId:'1',start:0,end:10000}]);
assert.equal((await call('/api/routes',wholeRoute,auth)).status,200);
assert.equal((await call('/api/routes',{...route,id:'already-done',keepCovered:true},auth)).status,409);
const campaign=(index,spanId)=>({...wholeRoute,id:'campaign-whole-'+index,spans:[routeSpan(spanId)],campaign:{id:'campaign-whole',index,total:2,name:'Integral'}});
const completedPart=await call('/api/routes',campaign(1,'1'),auth);
assert.equal(completedPart.status,201,JSON.stringify(completedPart.data));
assert.equal(completedPart.data.route.pendingAtDispatchMetres,0);
assert.equal((await call('/api/routes',campaign(2,'10'),auth)).status,201);
const place=(id,fields)=>{
 const data={id,lat:-9.895,lon:-67.795,feeder:'TAN-01I2',...fields};
 sql.prepare('INSERT INTO shared_trees(id,data,version,updated_at,last_op,actor) VALUES(?,?,1,?,?,?)')
  .run(id,JSON.stringify(data),file.modified,'op-'+id,'inspetor');
};
place('map-route-linked',{span:'10',lat:-9.88});
place('map-route-near',{});
place('map-route-wrong-span',{span:'99'});
place('map-route-neighbor',{feeder:'TAN-01I3'});
place('map-route-far',{lat:-9.8});
const mapUrl='/api/control/map?q=map-route';
assert.equal((await call(mapUrl,undefined,auth)).data.map.count,5);
assert.equal((await call(mapUrl,{routeIds:['campaign-whole']},inspector)).status,403);
const routeMap=await call(mapUrl,{routeIds:['campaign-whole']},auth);
assert.equal(routeMap.status,200,JSON.stringify(routeMap.data));
assert.deepEqual(routeMap.data.map.points.map(row=>row.id).sort(),['map-route-linked','map-route-near']);
assert.equal((await call(mapUrl,{routeIds:['missing-route']},auth)).data.map.count,0);
for(const who of [auth,inspector]){
 const result=await call('/api/routes?coverage=1',undefined,who);
 assert.equal(result.status,200,JSON.stringify(result.data));
 const received=result.data.routes.find(route=>route.id==='whole-route');
 assert.deepEqual(received.spans.map(span=>span.id),['1','9']);
 assert.deepEqual(received.coveredBefore,[{spanId:'1',start:0,end:10000}]);
 assert.deepEqual(result.data.routes.find(route=>route.id==='reinspection-route').coveredBefore,undefined);
}
const now=new Date().toISOString(),makeVisit=(id,routeId,spanId,start=0,end=10000)=>({id,routeId,startedAt:now,endedAt:now,ranges:[{spanId,start,end}]});
const blockedDuplicate=await call('/api/routes/visit',makeVisit('visit-already-covered',wholeRoute.id,'1'),inspector);
assert.equal(blockedDuplicate.status,409);
assert.equal(blockedDuplicate.data.code,'inspection_already_complete');
const first=makeVisit('visit-first',normal.id,'2',0,5000);
assert.equal((await call('/api/routes/visit',first,inspector)).status,200);
const partial=makeVisit('visit-partial',normal.id,'2',2500,10000);
assert.deepEqual((await call('/api/routes/visit',partial,inspector)).data.visit.ranges,[{spanId:'2',start:5000,end:10000}]);
assert.equal((await call('/api/routes/visit',partial,inspector)).status,200,'retry of a clipped visit is idempotent');
assert.equal((await call('/api/routes/visit',makeVisit('visit-duplicate',normal.id,'2'),inspector)).status,409);
assert.equal((await call('/api/routes/visit',makeVisit('visit-reinspection',approved.id,'1'),inspector)).status,200);
const manualPath='/api/vera/progress?dataset=manual';
const manualPark={...territorial,ids:['16','2','8','9'],metres:[450,800,800,800],groupIds:[2,0,1,0],groups:[
 ['TAN-01I2','1','RBR111','URBANO','RIO BRANCO'],['TAN-01I2','3','RBR111','RURAL','RIO BRANCO'],
 ['TAN-01I3','2','RBR112','URBANO','RIO BRANCO']
]};
const updatedPark=await call('/api/vera/progress?dataset=park',manualPark,auth);
assert.equal(updatedPark.status,200);
const manualScope={id:'test-review',feeder:'TAN-01I2',block:'RBR111',groups:[0],parkVersion:updatedPark.data.updatedAt,
 pendingSpans:1,pendingMetres:800,reason:'Conferido no relatório de vistoria'};
assert.equal((await call(manualPath,manualScope,inspector)).status,403);
assert.equal((await call(manualPath,{...manualScope,parkVersion:'old-version'},auth)).status,409);
assert.equal((await call(manualPath,{...manualScope,pendingMetres:801},auth)).status,409);
assert.equal((await call(manualPath,{...manualScope,block:'DIFFERENT'},auth)).status,400);
const confirmation=await call(manualPath,manualScope,auth);
assert.equal(confirmation.status,201,JSON.stringify(confirmation.data));
assert.deepEqual(confirmation.data.manual.ranges,[['9',0,10000]]);
assert.deepEqual((await call(manualPath,manualScope,auth)).data,confirmation.data);
assert.equal((await call(manualPath,{...manualScope,id:'another-review'},auth)).status,409);
assert.deepEqual((await call('/api/vera/progress',undefined,auth)).data.manual,[confirmation.data.manual]);
assert.deepEqual((await call('/api/routes/inspection-check',{ids:['8','9']},auth)).data.completed,['9']);
assert.equal((await call('/api/routes/visit',makeVisit('visit-after-review',wholeRoute.id,'9'),inspector)).data.code,'inspection_already_complete');
const batchManual={parkVersion:manualScope.parkVersion,items:[
 {...manualScope,id:'test-bulk-review-rural',groups:[1]},
 {id:'test-bulk-review-other',feeder:'TAN-01I3',block:'RBR112',groups:[2],pendingSpans:1,pendingMetres:450}
]};
assert.equal((await call(manualPath,batchManual,inspector)).status,403);
const invalidBatch={...batchManual,items:[batchManual.items[0],{...batchManual.items[1],pendingMetres:449}]};
assert.equal((await call(manualPath,invalidBatch,auth)).status,409);
assert.equal(sql.prepare('SELECT count(*) n FROM campo_vera_manual').get().n,1,'saldo alterado rejeita o lote inteiro');
const bulkResult=await call(manualPath,batchManual,auth);
assert.equal(bulkResult.status,201,JSON.stringify(bulkResult.data));
assert.deepEqual(bulkResult.data.manual.map(record=>[record.block,record.reason,record.ranges]),[
 ['RBR111','',[['8',0,10000]]],['RBR112','',[['16',0,10000]]]
]);
assert.deepEqual((await call(manualPath,batchManual,auth)).data,bulkResult.data,'reenvio conserva os mesmos registros');
assert.equal(sql.prepare('SELECT count(*) n FROM campo_vera_manual').get().n,3);
assert.deepEqual((await call('/api/routes/inspection-check',{ids:['8','9','16']},auth)).data.completed,['8','9','16']);
console.log('PASS VERA: leitura só de administrador, token só para envio, validação, publicação atômica por geração, miniaturas e nenhuma escrita em shared_trees. Banco em memória.');
