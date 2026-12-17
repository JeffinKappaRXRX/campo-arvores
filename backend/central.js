const CENTRAL_NAME=/^[a-z0-9_]{1,40}$/,CENTRAL_GENERATION=/^cen-[0-9]{8,20}$/,CENTRAL_BODY=/^[A-Za-z0-9+/]+={0,2}$/;
function centralMissingTable(e){return /no such table/i.test(String(e?.message||e));}
async function centralMeta(db){const {results}=await db.prepare('SELECT key,value FROM central_meta').all();return Object.fromEntries(results.map(r=>[r.key,r.value]));}
const SOLIC_TIPOS=new Set(['PD','AVULSA']),SOLIC_SITUACOES=new Set(['Rascunho','Enviada','Atendida','Cancelada']),SOLIC_ID=/^[a-f0-9-]{36}$/;
// Valida tudo no servidor: a tela só oferece material ativo, mas é aqui que a solicitação é gravada.
function solicitacaoValida(b){
 if(!b||typeof b!=='object')throw sharedError('Solicitação inválida.');
 if(!SOLIC_TIPOS.has(b.tipo))throw sharedError('Tipo inválido.');
 if(!SOLIC_SITUACOES.has(b.situacao))throw sharedError('Situação inválida.');
 if(b.tipo==='PD'&&!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(b.mesPd||''))throw sharedError('Informe o mês do plano de demanda.');
 if(typeof (b.obs??'')!=='string'||(b.obs||'').length>1000)throw sharedError('Observação longa demais.');
 if(!Array.isArray(b.itens)||!b.itens.length||b.itens.length>500)throw sharedError('Inclua de 1 a 500 itens.');
 const vistos=new Set(),itens=b.itens.map(i=>{const cod=Number(i?.cod),qtd=Number(i?.qtd);if(!Number.isSafeInteger(cod)||cod<=0)throw sharedError('Código de material inválido.');if(!Number.isFinite(qtd)||qtd<=0||qtd>1e8)throw sharedError('Quantidade inválida no material '+cod+'.');if(vistos.has(cod))throw sharedError('Material '+cod+' repetido.');vistos.add(cod);return {cod,desc:String(i.desc||'').slice(0,200),un:String(i.un||'').slice(0,40),qtd};});
 return {tipo:b.tipo,mesPd:b.tipo==='PD'?b.mesPd:null,situacao:b.situacao,obs:b.obs||'',itens};
}
async function centralSolicitacoes(request,db){
 if(request.method==='GET'){const {results}=await db.prepare('SELECT id,tipo,mes_pd,situacao,obs,itens,criado_em,atualizado_em FROM central_solicitacoes ORDER BY criado_em DESC LIMIT 500').all();return json({solicitacoes:results.map(r=>({id:r.id,tipo:r.tipo,mesPd:r.mes_pd,situacao:r.situacao,obs:r.obs,itens:JSON.parse(r.itens),criadoEm:r.criado_em,atualizadoEm:r.atualizado_em}))});}
 if(request.method!=='POST')throw sharedError('Use GET ou POST.',405);
 if(Number(request.headers.get('content-length')||0)>400000)throw sharedError('Solicitação grande demais.',413);
 let body;try{body=await request.json();}catch{throw sharedError('Solicitação inválida.');}
 const s=solicitacaoValida(body),now=new Date().toISOString();
 if(body.id!=null){if(!SOLIC_ID.test(String(body.id)))throw sharedError('Solicitação inválida.');const out=await db.prepare('UPDATE central_solicitacoes SET tipo=?,mes_pd=?,situacao=?,obs=?,itens=?,atualizado_em=? WHERE id=?').bind(s.tipo,s.mesPd,s.situacao,s.obs,JSON.stringify(s.itens),now,body.id).run();if(!out.meta?.changes)throw sharedError('Solicitação não encontrada.',404);return json({id:body.id,atualizadoEm:now});}
 const id=crypto.randomUUID();await db.prepare('INSERT INTO central_solicitacoes(id,tipo,mes_pd,situacao,obs,itens,criado_em,atualizado_em) VALUES(?,?,?,?,?,?,?,?)').bind(id,s.tipo,s.mesPd,s.situacao,s.obs,JSON.stringify(s.itens),now,now).run();return json({id,criadoEm:now});
}
// Data marco e premissas editadas na tela: sobrevivem ao envio diário e valem em qualquer computador.
const PREM_CHAVE=/^[A-Za-z0-9_.\/ ÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç-]{1,60}$/;
async function centralPremissas(request,db){
 if(request.method==='GET'){try{const {results}=await db.prepare('SELECT chave,valor,atualizado_em FROM central_premissas').all();return json({premissas:Object.fromEntries(results.map(r=>[r.chave,JSON.parse(r.valor)])),atualizadoEm:results.reduce((a,r)=>r.atualizado_em>a?r.atualizado_em:a,'')||null});}catch(e){if(centralMissingTable(e))return json({premissas:{},atualizadoEm:null});throw e;}}
 if(request.method!=='POST')throw sharedError('Use GET ou POST.',405);
 if(Number(request.headers.get('content-length')||0)>40000)throw sharedError('Premissas grandes demais.',413);
 let body;try{body=await request.json();}catch{throw sharedError('Premissas inválidas.');}
 const p=body?.premissas;if(!p||typeof p!=='object'||Array.isArray(p))throw sharedError('Premissas inválidas.');const itens=Object.entries(p);if(!itens.length||itens.length>200)throw sharedError('Envie de 1 a 200 premissas.');
 for(const [k,v]of itens){if(!PREM_CHAVE.test(k))throw sharedError('Nome de premissa inválido.');if(v!==null&&!(typeof v==='number'&&Number.isFinite(v))&&!(typeof v==='string'&&v.length<=60))throw sharedError('Valor inválido em '+k+'.');}
 // A tabela nasce no primeiro salvamento: não depende de aplicar o esquema à mão.
 await db.prepare('CREATE TABLE IF NOT EXISTS central_premissas(chave TEXT PRIMARY KEY,valor TEXT NOT NULL,atualizado_em TEXT NOT NULL)').run();
 const now=new Date().toISOString();await db.batch(itens.map(([k,v])=>v===null||v===''?db.prepare('DELETE FROM central_premissas WHERE chave=?').bind(k):db.prepare('INSERT OR REPLACE INTO central_premissas(chave,valor,atualizado_em) VALUES(?,?,?)').bind(k,JSON.stringify(v),now)));
 return json({salvas:itens.length,atualizadoEm:now});
}
// Plano de Poda MT: base montada no navegador do administrador a partir dos arquivos do SGM; troca atômica por geração.
const PPMT_GEN=/^ppmt-[0-9]{8,20}$/;async function centralPlanoPodaMT(request,db){await db.prepare('CREATE TABLE IF NOT EXISTS central_ppmt(gen TEXT NOT NULL,part INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(gen,part))').run();await db.prepare('CREATE TABLE IF NOT EXISTS central_ppmt_meta(k TEXT PRIMARY KEY,v TEXT NOT NULL)').run();const u=new URL(request.url);if(request.method==='GET'){const meta=Object.fromEntries((await db.prepare('SELECT k,v FROM central_ppmt_meta').all()).results.map(r=>[r.k,r.v]));if(!u.searchParams.has('part'))return json({gen:meta.gen||null,parts:Number(meta.parts||0),updatedAt:meta.updatedAt||null,info:meta.info?JSON.parse(meta.info):null});const part=Number(u.searchParams.get('part')),gen=u.searchParams.get('gen')||'';if(!PPMT_GEN.test(gen)||!Number.isSafeInteger(part)||part<0||part>99)throw sharedError('Consulta inválida.');const row=await db.prepare('SELECT body FROM central_ppmt WHERE gen=? AND part=?').bind(gen,part).first();if(!row)throw sharedError('Base atualizada: recarregue a página.',409);return json({body:row.body});}if(request.method!=='POST')throw sharedError('Use GET ou POST.',405);if(Number(request.headers.get('content-length')||0)>1200000)throw sharedError('Parte grande demais.',413);let b;try{b=await request.json();}catch{throw sharedError('Envio inválido.');}if(!PPMT_GEN.test(b?.gen||''))throw sharedError('Geração inválida.');if(b.action==='part'){if(!Number.isSafeInteger(b.part)||b.part<0||b.part>99||typeof b.data!=='string'||!b.data.length||b.data.length>1000000||!CENTRAL_BODY.test(b.data))throw sharedError('Parte inválida.');await db.prepare('INSERT OR REPLACE INTO central_ppmt(gen,part,body) VALUES(?,?,?)').bind(b.gen,b.part,b.data).run();return json({saved:true});}if(b.action==='commit'){const parts=b.parts;if(!Number.isSafeInteger(parts)||parts<1||parts>99)throw sharedError('Partes inválidas.');const n=(await db.prepare('SELECT COUNT(*) n FROM central_ppmt WHERE gen=?').bind(b.gen).first()).n;if(n!==parts)throw sharedError('Envio incompleto.',409);const info=JSON.stringify(b.info&&typeof b.info==='object'?b.info:{}).slice(0,4000),now=new Date().toISOString(),set=(k,v)=>db.prepare('INSERT OR REPLACE INTO central_ppmt_meta(k,v) VALUES(?,?)').bind(k,String(v));await db.batch([set('gen',b.gen),set('parts',parts),set('updatedAt',now),set('info',info),db.prepare('DELETE FROM central_ppmt WHERE gen<>?').bind(b.gen)]);return json({gen:b.gen,updatedAt:now});}throw sharedError('Ação inválida.');}
// Dados de gestão e orçamento: só administrador lê. Os arquivos vão comprimidos em partes e o navegador junta.
async function centralAPI(request,env){try{
 if(!isAdministrator(request,env))throw sharedError('Painel restrito ao administrador.',403);
 const u=new URL(request.url),db=await adminDb(env);let meta;
 if(u.pathname==='/api/central/solicitacoes')return await centralSolicitacoes(request,db);
 if(u.pathname==='/api/central/premissas')return await centralPremissas(request,db);
 if(u.pathname==='/api/central/plano-poda-mt')return await centralPlanoPodaMT(request,db);
 if(request.method!=='GET')throw sharedError('Use GET.',405);
 try{meta=await centralMeta(db);}catch(e){if(centralMissingTable(e))return json({generation:null,updatedAt:null,manifest:{}});throw e;}

 if(u.pathname==='/api/central/meta')return json({generation:meta.generation||null,updatedAt:meta.updatedAt||null,manifest:meta.manifest?JSON.parse(meta.manifest):{}});
 if(u.pathname==='/api/central/data'){const name=u.searchParams.get('name')||'',part=Number(u.searchParams.get('part')),generation=u.searchParams.get('generation')||'';if(!CENTRAL_NAME.test(name)||!Number.isSafeInteger(part)||part<0||part>999||!CENTRAL_GENERATION.test(generation))throw sharedError('Consulta inválida.');const row=await db.prepare('SELECT body FROM central_parts WHERE generation=? AND name=? AND part=?').bind(generation,name,part).first();if(!row)throw sharedError('Base atualizada: recarregue a página.',409);return json({body:row.body});}
 throw sharedError('Consulta não encontrada.',404);
}catch(e){return json({error:e.status?e.message:'Base temporariamente indisponível.'},e.status||503);}}
// Troca atômica: enquanto envia, o painel segue na geração anterior.
async function centralSync(request,env){try{
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 if(!env.VERA_SYNC_TOKEN||env.VERA_SYNC_TOKEN.length<32)return json({error:'Envio não configurado no Worker.'},503);
 if(!await equalSecret((request.headers.get('Authorization')||'').replace(/^Bearer /,''),env.VERA_SYNC_TOKEN))return json({error:'Token de envio inválido.'},401);
 if(Number(request.headers.get('content-length')||0)>2000000)return json({error:'Lote grande demais.'},413);
 let body;try{body=await request.json();}catch{return json({error:'Solicitação inválida.'},400);}
 const db=await adminDb(env),{action,generation}=body||{};
 if(!CENTRAL_GENERATION.test(generation||''))return json({error:'Geração inválida.'},400);
 if(action==='part'){const {name,part,data}=body;if(!CENTRAL_NAME.test(name||'')||!Number.isSafeInteger(part)||part<0||part>999||typeof data!=='string'||!data.length||data.length>1500000||!CENTRAL_BODY.test(data))return json({error:'Parte inválida.'},400);await db.prepare('INSERT OR REPLACE INTO central_parts(generation,name,part,body) VALUES(?,?,?,?)').bind(generation,name,part,data).run();return json({saved:true});}
 if(action==='commit'){
  const manifest=body.manifest;
  if(!manifest||typeof manifest!=='object'||!Object.keys(manifest).length||!Object.keys(manifest).every(k=>CENTRAL_NAME.test(k)&&Number.isSafeInteger(manifest[k]?.parts)&&manifest[k].parts>0))return json({error:'Manifesto inválido.'},400);
  const {results}=await db.prepare('SELECT name,COUNT(*) n FROM central_parts WHERE generation=? GROUP BY name').bind(generation).all(),found=Object.fromEntries(results.map(r=>[r.name,r.n]));
  for(const [k,v]of Object.entries(manifest))if(found[k]!==v.parts)return json({error:'Envio incompleto: '+k+'.'},409);
  // The operational refresh must retain the independently verified territorial references.
  // Copy inside the same transaction as the active generation switch and cleanup.
  const previous=await centralMeta(db),previousManifest=JSON.parse(previous.manifest||'{}'),preserve=[];
  for(const name of ['conjuntos_geo','postes_gis']){
   if(manifest[name]||!previousManifest[name])continue;
   const count=await db.prepare('SELECT COUNT(*) n FROM central_parts WHERE generation=? AND name=?').bind(previous.generation,name).first();
   if(count.n!==previousManifest[name].parts)return json({error:'Referência territorial incompleta: '+name+'.'},409);
   manifest[name]=previousManifest[name];
   if(previous.generation!==generation)preserve.push(db.prepare('INSERT OR REPLACE INTO central_parts(generation,name,part,body) SELECT ?,name,part,body FROM central_parts WHERE generation=? AND name=?').bind(generation,previous.generation,name));
  }
  const now=new Date().toISOString(),set=(k,v)=>db.prepare('INSERT OR REPLACE INTO central_meta(key,value) VALUES(?,?)').bind(k,String(v));
  await db.batch([...preserve,set('generation',generation),set('updatedAt',now),set('manifest',JSON.stringify(manifest)),db.prepare('DELETE FROM central_parts WHERE generation<>?').bind(generation)]);
  return json({generation,updatedAt:now});
 }
 return json({error:'Ação desconhecida.'},400);
}catch(e){if(centralMissingTable(e))return json({error:'Aplique backend/central-schema.sql no D1 antes do primeiro envio.'},503);return json({error:e.status?e.message:'Envio temporariamente indisponível.'},e.status||503);}}
