import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {DatabaseSync}from 'node:sqlite';
// Marcos do template VERA com dados fictícios, em SQLite na memória.
const sql=new DatabaseSync(':memory:');for(const file of ['shared-schema.sql','admin-schema.sql','homologacao-schema.sql','user-auth-schema.sql','vera-schema.sql'])sql.exec(await fs.readFile(new URL(file,import.meta.url),'utf8'));
class Query{constructor(text,args=[]){this.text=text;this.args=args;}bind(...a){return new Query(this.text,a);}async first(){return sql.prepare(this.text).get(...this.args)||null;}async all(){return {results:sql.prepare(this.text).all(...this.args)};}async run(){return {meta:{changes:Number(sql.prepare(this.text).run(...this.args).changes)}};}}
const DB={prepare:s=>new Query(s),withSession(){return this;},async batch(qs){sql.exec('BEGIN');try{const out=[];for(const q of qs)out.push(await q.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
const source=await fs.readFile(new URL('worker.js',import.meta.url),'utf8'),{default:app}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const env={APP_ORIGIN:'https://team.example',ADMIN_PASSWORD:'private-bootstrap-password',ADMIN_SESSION_SECRET:'s'.repeat(40),LOGIN_GUARD:{get:async()=>0,put:async()=>{}},SHARED_DB:DB,GOOGLE_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',GOOGLE_SCRIPT_TOKEN:'integration-test-secret'};
globalThis.fetch=async()=>Response.json({ok:true,records:[],deletedIds:[],nextOffset:null,revision:'one'});
async function call(path,body,cookie=''){const response=await app.fetch(new Request('https://api.test'+path,{method:body===undefined?'GET':'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);return {status:response.status,headers:response.headers,data:await response.json().catch(()=>null)};}
const root=await call('/api/admin/login',{password:env.ADMIN_PASSWORD}),cookie=root.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-admin-recovery=')).split(';')[0];
const get=path=>call('/api/control/vera-marcos'+path,undefined,cookie),post=(path,body)=>call('/api/control/vera-marcos'+path,body,cookie);
// `created` é a data do cadastro no celular; `arrived` é a hora em que ele chegou ao servidor.
function save(id,fields,arrived,created=arrived){
 const old=sql.prepare('SELECT * FROM shared_trees WHERE id=?').get(id),data={photos:[],createdAt:created,updatedAt:arrived,inspector:'Alice',feeder:'TST-01C1',mt:true,mtDistance:'0.5',height:'8',dap:'1',...(old?JSON.parse(old.data):{}),id,...fields};
 if(old)sql.prepare('UPDATE shared_trees SET data=?,version=version+1,updated_at=? WHERE id=?').run(JSON.stringify(data),arrived,id);
 else sql.prepare('INSERT INTO shared_trees(id,data,version,updated_at,last_op,actor) VALUES(?,?,1,?,?,?)').run(id,JSON.stringify(data),arrived,'op-'+id,'Alice');
}
sql.prepare('INSERT INTO vera_trees(generation,id,data) VALUES(?,?,?)').run('gen-00001','700',JSON.stringify({id:'700',especies:'Oiti',poste:'P700',alimentador:'TST-01C1',lat:-9.97,lon:-67.8,altura:9,dap:30,distMT:.4,data:'26/08/2025'}));
for(const [k,v] of [['generation','gen-00001'],['updatedAt','2026-11-07T12:00:00.000Z'],['total','1'],['referencia','{}']])sql.prepare('INSERT INTO vera_meta(key,value) VALUES(?,?)').run(k,v);
save('antiga',{species:'Mangueira',pole:'P1',lat:-9.9,lon:-67.81,dap:'1'},'2026-12-10T12:00:00.000Z');
save('mesclada',{species:'Ingá',pole:'P2',lat:-9.91,lon:-67.82},'2026-12-10T12:00:00.000Z');
save('teste',{species:'Teste',pole:'P9',lat:-9.93,lon:-67.84},'2026-12-10T12:00:00.000Z');sql.prepare("INSERT INTO campo_record_labels(tree_id,classification,revision,updated_at,actor) VALUES('teste','homologacao',1,'2026-12-10T12:00:00.000Z','Alice')").run();
// Cadastrada antes do marco, mas só chegou depois: não foi no arquivo.
save('atrasada',{species:'Jambo',pole:'P3',lat:-9.92,lon:-67.83},'2026-12-21T12:00:00.000Z','2026-12-16T12:00:00.000Z');
save('nova',{species:'Mangueira',pole:'P1',lat:-9.900001,lon:-67.810001},'2026-12-22T12:00:00.000Z');
const cut='2026-12-17T20:00:00.000Z';

assert.equal((await call('/api/control/vera-marcos')).status,401,'exige login');
assert.equal((await get('/novas')).status,409,'sem marco inicial nada sai como novo');
const preview=(await post('/inicial/previa',{takenAt:cut})).data;
assert.deepEqual([preview.total,preview.baseVera,preview.campo,preview.novas,preview.chegaramDepois,preview.alteradas,preview.baseMudou],[3,1,2,2,1,0,false],JSON.stringify(preview));
assert.deepEqual(preview.mesmoDia,[]);
const sameDay=(await post('/inicial/previa',{takenAt:'2026-12-10T11:00:00.000Z'})).data.mesmoDia;assert.deepEqual(sameDay.map(t=>[t.id,t.enviada]),[['antiga',false],['mesclada',false]],'mostra quem chegou no dia e o lado em que ficou');
assert((await post('/inicial/previa',{takenAt:'2026-12-10T13:00:00.000Z'})).data.mesmoDia.every(t=>t.enviada));
assert.equal((await get('')).data.marcos.length,0,'a conferência não grava');
assert.equal((await post('/inicial',{takenAt:cut,total:2})).status,409,'só grava o que foi conferido');
assert.equal((await post('/inicial/previa',{takenAt:'2099-01-01T00:00:00Z'})).status,400);
const first=(await post('/inicial',{takenAt:cut,total:3})).data.marco;assert.equal(first.total,3);assert.equal(first.kind,'inicial');assert.equal(first.arquivo,false);
assert.equal((await post('/inicial',{takenAt:cut,total:3})).status,409,'um marco inicial só');

const query='?scope=park&idMode=empty&distanceUnit=cm&column=treeId';let fresh=(await get('/novas'+query)).data;
assert.deepEqual(fresh.rows.map(r=>r.id).sort(),['atrasada','nova'],'atrasada entra pelo ID, homologação fica fora');
assert.equal(fresh.headers[17],'ID DA ARVORE');assert.equal(fresh.rows[0].values[8],50,'distância em cm');
assert.deepEqual(fresh.repetidas.map(r=>[r.id,r.igualA]),[['nova','antiga']],'mesma espécie ao lado de árvore já enviada é apontada');
const all=await call('/api/control/export?scope=park&format=package&distanceUnit=cm',undefined,cookie);assert.equal(all.data.rows.length,5,'a extração completa continua igual');
// Mesclar uma nova com uma já enviada não a devolve ao template.
save('mesclada-destino',{species:'Ingá',pole:'P2',lat:-9.91,lon:-67.82},'2026-12-22T13:00:00.000Z');assert.equal((await get('/novas'+query)).data.rows.length,3);
sql.prepare("INSERT INTO shared_merges(source_id,target_id,operation_id,source_version,target_version,created_at,actor) VALUES('mesclada','mesclada-destino','op-m',1,1,'2026-12-22T14:00:00.000Z','Alice')").run();sql.prepare("UPDATE shared_trees SET deleted=1,version=2,updated_at='2026-12-22T14:00:00.000Z' WHERE id='mesclada'").run();
assert.deepEqual((await get('/novas'+query)).data.rows.map(r=>r.id).sort(),['atrasada','nova']);
// Período e filtro valem, e o que ficar de fora continua novo.
assert.deepEqual((await get('/novas'+query+'&to=2026-12-16')).data.rows.map(r=>r.id),['atrasada']);
const partial=(await get('/novas'+query+'&parkQuery=Jambo')).data;assert.deepEqual(partial.rows.map(r=>r.id),['atrasada']);assert.equal(partial.pendentes,2);

// Prévia do Street View vai no template como as outras; dá para deixar de fora, e ela continua nova. Conferida pela equipe, deixa de ser prévia.
save('sv_10_1',{species:'Ipê',pole:'P10',lat:-9.95,lon:-67.86},'2026-12-29T12:00:00.000Z');sql.prepare("UPDATE shared_trees SET actor='Administrador · importação' WHERE id='sv_10_1'").run();
save('sv_11_1',{species:'Ipê',pole:'P11',lat:-9.96,lon:-67.87},'2026-12-29T12:00:00.000Z');
const withPreview=(await get('/novas'+query)).data,noPreview=(await get('/novas'+query+'&previas=0')).data;
assert.deepEqual([withPreview.rows.length,withPreview.previas,withPreview.pendentes],[4,1,4]);assert.deepEqual(noPreview.rows.map(r=>r.id).sort(),['atrasada','nova','sv_11_1']);assert.deepEqual([noPreview.previas,noPreview.pendentes],[1,4],'a prévia deixada de fora continua nova');
sql.prepare("DELETE FROM shared_trees WHERE id LIKE 'sv_%'").run();

const register=(extraction,id)=>post('/registrar',{id,base:extraction.base,headers:extraction.headers,rows:extraction.rows,options:{unit:'cm',formato:'zip'}});
assert.equal((await register({...partial,rows:[]},'marco-0')).status,400);
const second=(await register(partial,'marco-1')).data.marco;assert.equal(second.total,1);assert.equal(second.arquivo,true);
assert.equal((await register(partial,'marco-1')).data.marco.total,1,'repetir a confirmação não cria outro marco');assert.equal((await get('')).data.marcos.length,2);
assert.equal((await register(fresh,'marco-2')).status,409,'arquivo montado antes do último marco não registra');
assert.equal((await register({...fresh,base:'marco-1'},'marco-2')).status,409,'árvore já enviada não vai duas vezes');assert.equal((await get('')).data.marcos.length,2,'a recusa não deixa marco pela metade');
fresh=(await get('/novas'+query)).data;assert.deepEqual(fresh.rows.map(r=>r.id),['nova']);
// Baixar de novo traz os mesmos valores, mesmo que a árvore tenha mudado.
save('atrasada',{dap:'44'},'2026-12-23T12:00:00.000Z');save('antiga',{dap:'35',height:'8.0'},'2026-12-23T12:00:00.000Z');
const again=(await get('/arquivo?id=marco-1')).data;assert.deepEqual(again.rows.map(r=>r.values),partial.rows.map(r=>r.values));assert.equal((await get('/arquivo?id='+first.id)).status,404);
const changed=(await get('/alteradas')).data;assert.deepEqual(changed.arvores.map(t=>[t.id,t.campos]).sort(),[['antiga',[{campo:'DAP (cm)',antes:1,agora:35}]],['atrasada',[{campo:'DAP (cm)',antes:1,agora:44}]]]);
// Desfazer: só o mais recente, e as árvores voltam a ser novas.
assert.equal((await post('/desfazer',{id:first.id})).status,409);assert.equal((await post('/desfazer',{id:'marco-1'})).status,200);
assert.deepEqual((await get('/novas'+query)).data.rows.map(r=>r.id).sort(),['atrasada','nova']);assert.equal((await get('/arquivo?id=marco-1')).status,404);
assert.equal((await post('/desfazer',{id:first.id})).status,200);

// Marco inicial pelo arquivo: ID quando há foto, poste e coordenada quando não há, e aviso do que não achou.
const lines=[{id:'antiga',certo:true},{id:'700'},{id:'',poste:'P2',lat:'-9,91',lon:'-67.82',especie:'Ingá'},{id:'',poste:'P999',lat:-9,lon:-67,especie:'Sumiu'},{id:'excluida-depois',certo:true}];
const file=(await post('/inicial/previa',{takenAt:cut,linhas:lines})).data;
assert.deepEqual([file.origem,file.linhas,file.total,file.naoEncontradas,file.foraDoParque,file.exemplos[0].poste],['arquivo',5,4,1,1,'P999'],JSON.stringify(file));
assert.equal((await post('/inicial',{takenAt:cut,linhas:lines,total:4,arquivo:'template-vera.xlsx'})).status,200);
assert.deepEqual((await get('/novas'+query)).data.rows.map(r=>r.id).sort(),['atrasada','nova']);
assert.equal((await get('/alteradas')).data.arvores[0].campos[0].antes,1,'com o arquivo, o valor antigo vem do histórico');
// Lista do que o VERA aceitou, sem ID do ÁRBORA: casa por posição, separa repetidas e deixa o resto para reenviar.
for(const marco of (await get('')).data.marcos.filter(x=>!x.undoneAt))assert.equal((await post('/desfazer',{id:marco.id})).status,200);
const todas=(await get('')).data.marcos.every(x=>x.undoneAt);assert.ok(todas);
save('v1',{species:'Oiti',pole:'V1',lat:-9.123456,lon:-67.123456},'2026-12-01T12:00:00.000Z');save('v2',{species:'Ipê',pole:'V1',lat:-9.123456,lon:-67.123456},'2026-12-01T12:00:00.000Z');save('v3',{species:'Oiti',pole:'V3',lat:-9.2,lon:-67.2},'2026-12-01T12:00:00.000Z');
const aceitas=[{id:'700',poste:'',lat:'-9,12346',lon:'-67,12346',especie:'IPE'},{poste:'V1',lat:'-9.12346',lon:'-67.12346',especie:'Oiti'},{poste:'V1',lat:'-9.12346',lon:'-67.12346',especie:'Oiti'},{poste:'X9',lat:'-9.5',lon:'-67.5',especie:'Oiti'}];
const corte='2026-12-20T12:00:00.000Z',previa=(await post('/inicial/previa',{takenAt:corte,linhas:aceitas,aceitas:true})).data;
assert.deepEqual([previa.origem,previa.total,previa.repetidasNoArquivo,previa.naoEncontradas],['vera',2,1,1],JSON.stringify(previa));
assert.ok(previa.aReenviar.some(r=>r.id==='v3')&&previa.aReenviar.some(r=>r.id==='vera-700')&&!previa.aReenviar.some(r=>['v1','v2'].includes(r.id)));
const inicio=(await post('/inicial',{takenAt:corte,linhas:aceitas,aceitas:true,total:previa.total})).data.marco;assert.equal(inicio.total,2);
let saem=(await get('/novas')).data.rows.map(r=>r.id);assert.ok(saem.includes('v3')&&!saem.includes('v1')&&!saem.includes('v2')&&saem.includes('vera-700'));
assert.equal((await post('/devolver',{id:inicio.id,arvores:['v1','v3']})).status,409,'árvore fora do marco não altera nada');
const menos=(await post('/devolver',{id:inicio.id,arvores:['v1']})).data.marco;assert.deepEqual([menos.total,menos.devolvidas],[1,1]);
saem=(await get('/novas')).data.rows.map(r=>r.id);assert.ok(saem.includes('v1')&&!saem.includes('v2'));
assert.equal((await get('/inventada')).status,404);
const add=await call('/api/admin/users',{name:'i',email:'i@test.example',username:'inspetor',password:'Individual-password-2026',role:'inspector',blocked:false},cookie);assert.equal(add.status,200);
const login=await call('/api/auth/login',{username:'inspetor',password:'Individual-password-2026'}),inspector=login.headers.getSetCookie().find(s=>s.startsWith('__Host-campo-session=')).split(';')[0];
assert.equal((await call('/api/control/vera-marcos',undefined,inspector)).status,403,'inspetor não vê nem registra marcos');
console.log('PASS marcos VERA: marco inicial por data e por arquivo, só novas por ID, atrasadas, mescladas, filtro parcial, sem duplicar, novo download, alteradas, desfazer, lista aceita pelo VERA, devolver recusadas e acesso restrito. Dados fictícios em memória.');
