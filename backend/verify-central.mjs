import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {DatabaseSync}from 'node:sqlite';
const sql=new DatabaseSync(':memory:');for(const file of ['shared-schema.sql','admin-schema.sql','homologacao-schema.sql','user-auth-schema.sql','vera-schema.sql'])sql.exec(await fs.readFile(new URL(file,import.meta.url),'utf8'));
class Query{constructor(text,args=[]){this.text=text;this.args=args;}bind(...a){return new Query(this.text,a);}async first(){return sql.prepare(this.text).get(...this.args)||null;}async all(){return {results:sql.prepare(this.text).all(...this.args)};}async run(){return {meta:{changes:Number(sql.prepare(this.text).run(...this.args).changes)}};}}
const DB={prepare:s=>new Query(s),withSession(){return this;},async batch(qs){sql.exec('BEGIN');try{const out=[];for(const q of qs)out.push(await q.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const source=await fs.readFile(new URL('worker.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const token='t'.repeat(40),env={APP_ORIGIN:'https://team.example',ADMIN_PASSWORD:'private-bootstrap-password',ADMIN_SESSION_SECRET:'s'.repeat(40),LOGIN_GUARD:{get:async()=>0,put:async()=>{}},SHARED_DB:DB,VERA_SYNC_TOKEN:token,GOOGLE_SCRIPT_URL:'https://script.google.com/macros/s/test/exec'};
async function call(path,body,{cookie='',bearer=''}={}){const response=await app.fetch(new Request('https://api.test'+path,{method:body===undefined?'GET':'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);return {response,status:response.status,data:await response.clone().json()};}
const sync=(body,bearer=token)=>call('/api/central/sync',body,{bearer});
const root=await call('/api/admin/login',{password:env.ADMIN_PASSWORD}),auth={cookie:root.response.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-admin-recovery=')).split(';')[0]};
// Antes do schema o painel não quebra e o envio explica o que falta.
assert.equal((await call('/api/central/meta',undefined,auth)).data.generation,null);assert.equal((await sync({action:'part',generation:'cen-20261102',name:'resumo',part:0,data:'AAAA'})).status,503);
sql.exec(await fs.readFile(new URL('central-schema.sql',import.meta.url),'utf8'));
// Sem login não lê, inspetor não lê, token de envio não lê, token errado não escreve.
assert.equal((await call('/api/central/meta')).status,401);assert.equal((await call('/api/central/meta',undefined,{bearer:token})).status,401);assert.equal((await sync({action:'part',generation:'cen-20261102',name:'resumo',part:0,data:'AAAA'},'x'.repeat(40))).status,401);
const add=await call('/api/admin/users',{name:'i',email:'i@test.example',username:'inspetor',password:'Individual-password-2026',role:'inspector',blocked:false},auth);assert.equal(add.status,200);const login=await call('/api/auth/login',{username:'inspetor',password:'Individual-password-2026'}),inspector={cookie:login.response.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-session=')).split(';')[0]};
assert.equal((await call('/api/central/meta',undefined,inspector)).status,403,'orçamento e carteira são só do administrador');assert.equal((await call('/api/central/data?name=resumo&part=0&generation=cen-20261102',undefined,inspector)).status,403);
// Validações.
assert.equal((await sync({action:'part',generation:'../x',name:'resumo',part:0,data:'AAAA'})).status,400);assert.equal((await sync({action:'part',generation:'cen-20261102',name:"x' OR 1",part:0,data:'AAAA'})).status,400);assert.equal((await sync({action:'part',generation:'cen-20261102',name:'resumo',part:0,data:'<script>'})).status,400);assert.equal((await sync({action:'nada',generation:'cen-20261102'})).status,400);
// Geração 1: incompleta não publica; completa publica.
assert.equal((await sync({action:'part',generation:'cen-20261102',name:'resumo',part:0,data:'AAAA'})).status,200);
assert.equal((await sync({action:'commit',generation:'cen-20261102',manifest:{resumo:{parts:2,bytes:8}}})).status,409);assert.equal((await call('/api/central/meta',undefined,auth)).data.generation,null);
assert.equal((await sync({action:'part',generation:'cen-20261102',name:'resumo',part:1,data:'BBBB'})).status,200);assert.equal((await sync({action:'commit',generation:'cen-20261102',manifest:{resumo:{parts:2,bytes:8}}})).status,200);
let m=(await call('/api/central/meta',undefined,auth)).data;assert.equal(m.generation,'cen-20261102');assert.equal(m.manifest.resumo.parts,2);assert.equal((await call('/api/central/data?name=resumo&part=1&generation=cen-20261102',undefined,auth)).data.body,'BBBB');
// Geração 2: durante o envio segue a anterior; no commit a antiga sai; quem pede a antiga é avisado.
await sync({action:'part',generation:'cen-20261103',name:'resumo',part:0,data:'CCCC'});assert.equal((await call('/api/central/meta',undefined,auth)).data.generation,'cen-20261102');
await sync({action:'commit',generation:'cen-20261103',manifest:{resumo:{parts:1,bytes:4}}});assert.equal((await call('/api/central/meta',undefined,auth)).data.generation,'cen-20261103');assert.equal((await call('/api/central/data?name=resumo&part=0&generation=cen-20261102',undefined,auth)).status,409);assert.equal(sql.prepare('SELECT COUNT(*) n FROM central_parts').get().n,1);
// Solicitação de material: só administrador, com validação no servidor; o envio diário não apaga.
const pd={tipo:'PD',mesPd:'2027-02',situacao:'Rascunho',obs:'teste',itens:[{cod:90404,desc:'CRUZETA',un:'PC',qtd:10}]};
assert.equal((await call('/api/central/solicitacoes',pd)).status,401);assert.equal((await call('/api/central/solicitacoes',pd,inspector)).status,403);assert.equal((await call('/api/central/solicitacoes',undefined,inspector)).status,403);assert.equal((await call('/api/central/solicitacoes',pd,{bearer:token})).status,401);
for(const ruim of [{...pd,mesPd:'2027-13'},{...pd,mesPd:undefined},{...pd,tipo:'X'},{...pd,situacao:'X'},{...pd,itens:[]},{...pd,itens:[{cod:'abc',qtd:1}]},{...pd,itens:[{cod:1,qtd:0}]},{...pd,itens:[{cod:1,qtd:-1}]},{...pd,itens:[{cod:1,qtd:1},{cod:1,qtd:2}]},{...pd,id:"x' OR 1"}])assert.equal((await call('/api/central/solicitacoes',ruim,auth)).status,400,JSON.stringify(ruim));
const novaS=await call('/api/central/solicitacoes',pd,auth);assert.equal(novaS.status,200);assert.equal((await call('/api/central/solicitacoes',{...pd,tipo:'AVULSA',mesPd:'lixo',itens:[{cod:5,qtd:1.5}]},auth)).status,200,'avulsa não usa mês');
let ls=(await call('/api/central/solicitacoes',undefined,auth)).data.solicitacoes;assert.equal(ls.length,2);assert.equal(ls.find(x=>x.tipo==='AVULSA').mesPd,null);assert.equal(ls.find(x=>x.tipo==='PD').itens[0].qtd,10);
assert.equal((await call('/api/central/solicitacoes',{...pd,id:novaS.data.id,situacao:'Enviada',itens:[{cod:90404,qtd:20}]},auth)).status,200);ls=(await call('/api/central/solicitacoes',undefined,auth)).data.solicitacoes;assert.equal(ls.find(x=>x.id===novaS.data.id).situacao,'Enviada');assert.equal(ls.find(x=>x.id===novaS.data.id).itens[0].qtd,20);
assert.equal((await call('/api/central/solicitacoes',{...pd,id:'00000000-0000-4000-8000-000000000000'},auth)).status,404);
await sync({action:'part',generation:'cen-20261104',name:'resumo',part:0,data:'DDDD'});await sync({action:'commit',generation:'cen-20261104',manifest:{resumo:{parts:1,bytes:4}}});assert.equal((await call('/api/central/solicitacoes',undefined,auth)).data.solicitacoes.length,2);
// Premissas: só administrador, valor inválido não entra e valor nulo apaga.
assert.equal((await call('/api/central/premissas',{premissas:{a:1}})).status,401);assert.equal((await call('/api/central/premissas',{premissas:{a:1}},inspector)).status,403);
assert.deepEqual((await call('/api/central/premissas',undefined,auth)).data.premissas,{});
for(const ruim of [{},{premissas:[]},{premissas:{}},{premissas:{'x;drop':1}},{premissas:{a:{b:1}}},{premissas:{a:'x'.repeat(61)}}])assert.equal((await call('/api/central/premissas',ruim,auth)).status,400);
assert.equal((await call('/api/central/premissas',{premissas:{marcoInsp:'2025-11-01',mesesNaoVera:6,'marco.CHAVE CRÍTICA':'2026-02-01'}},auth)).status,200);
let pm=(await call('/api/central/premissas',undefined,auth)).data.premissas;assert.equal(pm.marcoInsp,'2025-11-01');assert.equal(pm.mesesNaoVera,6);assert.equal(pm['marco.CHAVE CRÍTICA'],'2026-02-01');
await call('/api/central/premissas',{premissas:{marcoInsp:null}},auth);pm=(await call('/api/central/premissas',undefined,auth)).data.premissas;assert.equal(pm.marcoInsp,undefined);assert.equal(pm.mesesNaoVera,6);
// O VERA não é tocado por este envio.
assert.equal((await call('/api/vera/trees',undefined,auth)).status,200);
// A separately imported geography survives the next operational refresh.
await sync({action:'part',generation:'cen-20261105',name:'resumo',part:0,data:'EEEE'});
await sync({action:'part',generation:'cen-20261105',name:'conjuntos_geo',part:0,data:'FFFF'});
await sync({action:'part',generation:'cen-20261105',name:'postes_gis',part:0,data:'KKKK'});
assert.equal((await sync({action:'commit',generation:'cen-20261105',manifest:{resumo:{parts:1,bytes:4},conjuntos_geo:{parts:1,bytes:4,sha256:'verified'},postes_gis:{parts:1,bytes:4}}})).status,200);
await sync({action:'part',generation:'cen-20261106',name:'resumo',part:0,data:'GGGG'});
assert.equal((await sync({action:'commit',generation:'cen-20261106',manifest:{resumo:{parts:1,bytes:4}}})).status,200);
assert.equal((await call('/api/central/data?name=conjuntos_geo&part=0&generation=cen-20261106',undefined,auth)).data.body,'FFFF');
assert.equal((await call('/api/central/meta',undefined,auth)).data.manifest.conjuntos_geo.sha256,'verified');
assert.equal((await call('/api/central/data?name=postes_gis&part=0&generation=cen-20261106',undefined,auth)).data.body,'KKKK');
assert.equal((await call('/api/central/data?name=postes_gis&part=0&generation=cen-20261106',undefined,inspector)).status,403);
assert.equal((await call('/api/central/data?name=conjuntos_geo&part=0&generation=cen-20261106',undefined,inspector)).status,403);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM central_parts WHERE generation<>'cen-20261106'").get().n,0);
// Explicit complete replacement wins; an incomplete replacement cannot activate.
await sync({action:'part',generation:'cen-20261107',name:'resumo',part:0,data:'HHHH'});
assert.equal((await sync({action:'commit',generation:'cen-20261107',manifest:{resumo:{parts:1,bytes:4},conjuntos_geo:{parts:1,bytes:4}}})).status,409);
await sync({action:'part',generation:'cen-20261107',name:'conjuntos_geo',part:0,data:'IIII'});
assert.equal((await sync({action:'commit',generation:'cen-20261107',manifest:{resumo:{parts:1,bytes:4},conjuntos_geo:{parts:1,bytes:4}}})).status,200);
assert.equal((await call('/api/central/data?name=conjuntos_geo&part=0&generation=cen-20261107',undefined,auth)).data.body,'IIII');
// Plano de Poda MT: só administrador, envio em partes e troca atômica.
{const g='ppmt-20261216120000',pp=b=>call('/api/central/plano-poda-mt',b,auth);
 assert.ok([401,403].includes((await call('/api/central/plano-poda-mt')).status));
 assert.equal((await call('/api/central/plano-poda-mt',undefined,auth)).data.gen,null);
 assert.equal((await pp({action:'part',gen:g,part:0,data:'QUJD'})).status,200);
 assert.equal((await pp({action:'commit',gen:g,parts:2})).status,409);
 assert.equal((await pp({action:'part',gen:g,part:1,data:'REVG'})).status,200);
 assert.equal((await pp({action:'commit',gen:g,parts:2,info:{arquivos:1}})).status,200);
 const m=(await call('/api/central/plano-poda-mt',undefined,auth)).data;assert.equal(m.gen,g);assert.equal(m.parts,2);assert.equal(m.info.arquivos,1);
 assert.equal((await call('/api/central/plano-poda-mt?gen='+g+'&part=1',undefined,auth)).data.body,'REVG');
 assert.equal((await pp({action:'part',gen:'x',part:0,data:'QQ=='})).status,400);}
console.log('central ok: authentication, atomic generations, geographic preservation and replacement');
