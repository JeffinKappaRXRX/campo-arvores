// Base VERA corrigida: leitura restrita ao administrador; escrita só pelo envio local com VERA_SYNC_TOKEN.
const VERA_GENERATION=/^[a-z0-9-]{8,40}$/,VERA_ID=/^[A-Za-z0-9_-]{1,40}$/,VERA_IMAGE=/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i;
const veraMissingTable=e=>/no such table/i.test(String(e?.message||e));
// Só o necessário para a prévia de risco: nunca fotos, nem identificação de quem inspecionou além do nome já exibido no painel.
function veraLiveRecord(r,review){return {id:r.id,veraPositionOnly:r.veraPositionOnly===true,managementPosition:r.managementPosition===true,review:review||null,count:r.count??null,photoAsset:(r.photos||[]).find(p=>p.assetId)?.assetId||'',species:r.species||'',height:r.height??null,dap:r.dap??null,circ:r.circ??null,mt:r.mt===true,bt:r.bt===true,mtDistance:r.mtDistance??null,btDistance:r.btDistance??null,position:r.position||'',projection:r.projection||'',lat:r.lat??null,lon:r.lon??null,pole:r.pole||'',span:r.span||'',feeder:r.feeder||'',key:r.key||r.chave||'',poda:r.poda||'',note:String(r.note||'').slice(0,300),createdAt:r.createdAt||null,updatedAt:r.updatedAt||null,actor:r.sharedActor||r.lastInspector||r.inspector||''};}
// Para o mapa do inspetor: só o que ele precisa para achar e atualizar a árvore. Clientes e prioridade ficam no painel.
function veraFieldRow(t){return {id:t.id,lat:t.lat,lon:t.lon,coordOriginal:t.coordOriginal,especies:t.especies,qtd:t.qtd,grouped:t.grouped,altura:t.altura,dap:t.dap,origemDap:t.origemDap,distMT:t.distMT,distBT:t.distBT,distAT:t.distAT,projecao:t.projecao,classe:t.classe,acao:t.acao,poste:t.poste,vao:t.vao,alimentador:t.alimentador,ano:t.ano,logradouro:t.logradouro,observacao:t.observacao,poda:t.poda,registro:t.registro,seq:t.seq,nArvores:t.nArvores,origemArvore:t.origemArvore,metodo:t.metodo,confianca:t.confianca,fonte:t.fonte,especieConf:t.especieConf};}
// Volta para a planilha: tudo que o campo cadastrou, sem as fotos, que vêm uma a uma por field-photo.
function veraExportRecord(r,review){return {id:r.id,externalId:r.externalId||'',lat:r.lat??null,lon:r.lon??null,species:r.species||'',height:r.height??null,dap:r.dap??null,circ:r.circ??null,position:r.position||'',pole:r.pole||'',span:r.span||'',feeder:r.feeder||'',os:r.os||'',poda:r.poda||'',projection:r.projection||'',grouped:r.grouped||'',treeSite:r.treeSite||'',mt:r.mt===true,bt:r.bt===true,at:r.at===true,mtDistance:r.mtDistance??null,btDistance:r.btDistance??null,atDistance:r.atDistance??null,note:r.note||'',address:r.address||'',inspector:r.collectionInspector||r.inspector||'',lastInspector:r.sharedActor||r.lastInspector||'',createdAt:r.createdAt||null,updatedAt:r.updatedAt||null,sharedVersion:r.sharedVersion??null,folderUrl:r.folderUrl||r.googleReceipt?.folderUrl||'',photos:(r.photos||[]).map(p=>p.assetId).filter(Boolean),review:review||null};}
async function veraMeta(db){const {results}=await db.prepare('SELECT key,value FROM vera_meta').all();return Object.fromEntries(results.map(r=>[r.key,r.value]));}
async function veraReviews(db){try{const {results}=await db.prepare('SELECT tree_id,verificacao,obs,actor,updated_at FROM vera_field_review').all();return results;}catch(e){if(veraMissingTable(e))return [];throw e;}}
const veraPhotoId=id=>id.replace(/-\d+$/,'');
async function veraField(u,db){
 if(u.pathname==='/api/vera/field-photo'){const id=u.searchParams.get('id')||'';if(!VERA_ID.test(id))throw sharedError('ID inválido.');const row=await db.prepare('SELECT image FROM vera_thumbs WHERE id=?').bind(veraPhotoId(id)).first();if(!row)throw sharedError('Miniatura indisponível.',404);return json({image:row.image});}
 let meta;try{meta=await veraMeta(db);}catch(e){if(veraMissingTable(e))return json({generation:null,trees:[]});throw e;}
 const generation=meta.generation||null;if(generation&&u.searchParams.get('since')===generation)return json({generation,unchanged:true});
 const {results}=generation?await db.prepare('SELECT data FROM vera_trees WHERE generation=?').bind(generation).all():{results:[]};return json({generation,trees:results.map(r=>veraFieldRow(JSON.parse(r.data)))});
}
async function veraParkBase(db,generation){
 const {results}=generation?await db.prepare('SELECT data FROM vera_trees WHERE generation=?').bind(generation).all():{results:[]};
 return results.map(row=>JSON.parse(row.data));
}
async function veraParkLive(db,data){
 const [reviewRows,links]=await Promise.all([veraReviews(db),db.prepare('SELECT source_id,target_id FROM shared_merges').all()]);
 const reviews=new Map(reviewRows.map(row=>[row.tree_id,row]));
 return {
  merged:links.results.map(row=>({sourceId:row.source_id,targetId:row.target_id})),
  deleted:data.deletedIds.filter(id=>id.startsWith('vera-')),
  generatedAt:data.generatedAt,
  records:data.records.filter(r=>!r.baseline&&!r.archiveCleanupPending&&r.adminClassification!=='homologacao')
   .map(r=>veraLiveRecord(r,reviews.get(r.id)))
 };
}
async function veraAPI(request,env){try{
 const u=new URL(request.url);
 // Inspetores também leem: o gateway de acesso já exigiu o login antes de chegar aqui.
 if(u.pathname==='/api/vera/field'||u.pathname==='/api/vera/field-photo'){if(request.method!=='GET')throw sharedError('Use GET.',405);return await veraField(u,await adminDb(env));}
 if(!isAdministrator(request,env))throw sharedError('Painel restrito ao administrador.',403);const db=await adminDb(env);
 if(u.pathname==='/api/vera/review'){if(request.method!=='POST')throw sharedError('Use POST.',405);if(Number(request.headers.get('content-length')||0)>4096)throw sharedError('Solicitação grande demais.',413);let body;try{body=await request.json();}catch{throw sharedError('Solicitação inválida.');}const {id,verificacao,obs}=body||{};if(!sharedId(id))throw sharedError('ID inválido.');if(verificacao===''){await db.prepare('DELETE FROM vera_field_review WHERE tree_id=?').bind(id).run();return json({id,review:null});}if(!['CONFIRMADA','NÃO CONFIRMADA'].includes(verificacao))throw sharedError('Conferência inválida.');const review={tree_id:id,verificacao,obs:String(obs||'').slice(0,300),actor:String(env.CAMPO_USER?.name||env.CAMPO_USER?.username||'Administrador').slice(0,120),updated_at:new Date().toISOString()};await db.prepare('INSERT OR REPLACE INTO vera_field_review(tree_id,verificacao,obs,actor,updated_at) VALUES(?,?,?,?,?)').bind(review.tree_id,review.verificacao,review.obs,review.actor,review.updated_at).run();return json({id,review});}
 if(request.method!=='GET')throw sharedError('Use GET para consultar a base VERA.',405);let meta;
 try{meta=await veraMeta(db);}catch(e){if(veraMissingTable(e))return json({generation:null,updatedAt:null,total:0,trees:[]});throw e;}
 const generation=meta.generation||null;
 if(u.pathname==='/api/vera/meta'){const reviews=await veraReviews(db);return json({generation,updatedAt:meta.updatedAt||null,total:Number(meta.total||0),reviews:reviews.length+':'+reviews.reduce((m,r)=>r.updated_at>m?r.updated_at:m,'')});}
 if(u.pathname==='/api/vera/trees'){
  if(generation&&u.searchParams.get('since')===generation)return json({generation,unchanged:true});
  const trees=await veraParkBase(db,generation);
  return json({generation,updatedAt:meta.updatedAt||null,total:trees.length,trees,referencia:meta.referencia?JSON.parse(meta.referencia):null});
 }
 if(u.pathname==='/api/vera/live')return json(await veraParkLive(db,await controlUniverse(env)));
 if(u.pathname==='/api/vera/photo'){const id=u.searchParams.get('id')||'';if(!VERA_ID.test(id))throw sharedError('ID inválido.');const row=await db.prepare('SELECT image FROM vera_thumbs WHERE id=?').bind(veraPhotoId(id)).first();if(!row)throw sharedError('Miniatura indisponível.',404);return json({image:row.image});}
 throw sharedError('Consulta não encontrada.',404);
}catch(e){return json({error:e.status?e.message:'Base VERA temporariamente indisponível.'},e.status||503);}}
// Troca atômica: as linhas novas entram numa geração própria e o painel só passa a vê-las no commit.
async function veraSync(request,env){try{
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 if(!env.VERA_SYNC_TOKEN||env.VERA_SYNC_TOKEN.length<32)return json({error:'Envio VERA não configurado no Worker.'},503);
 if(!await equalSecret((request.headers.get('Authorization')||'').replace(/^Bearer /,''),env.VERA_SYNC_TOKEN))return json({error:'Token de envio inválido.'},401);
 if(Number(request.headers.get('content-length')||0)>9000000)return json({error:'Lote grande demais.'},413);
 let body;try{body=await request.json();}catch{return json({error:'Solicitação inválida.'},400);}
 const db=await adminDb(env),{action,generation}=body||{};
 if(action==='field-export'){const data=await controlLiveUniverse(env),reviews=new Map((await veraReviews(db)).map(r=>[r.tree_id,r]));return json({generatedAt:data.generatedAt,records:data.records.filter(r=>!r.archiveCleanupPending&&r.adminClassification!=='homologacao').map(r=>veraExportRecord(r,reviews.get(r.id))),deleted:data.deletedIds.filter(id=>id.startsWith('vera-'))});}
 if(action==='field-photo'){if(!sharedId(body.id)||!sharedId(body.asset))return json({error:'Foto inválida.'},400);const row=await db.prepare('SELECT image FROM shared_photos WHERE tree_id=? AND asset_id=?').bind(body.id,body.asset).first();if(!row)return json({error:'Foto não encontrada.'},404);return json({image:row.image});}
 if(action==='thumb-ids'){const {results}=await db.prepare('SELECT id FROM vera_thumbs').all();return json({ids:results.map(r=>r.id)});}
 if(action==='thumbs'){const items=body.items;if(!Array.isArray(items)||!items.length||items.length>40||!items.every(i=>VERA_ID.test(i?.id||'')&&typeof i.image==='string'&&i.image.length<300000&&VERA_IMAGE.test(i.image)))return json({error:'Miniaturas inválidas.'},400);await db.batch(items.map(i=>db.prepare('INSERT OR REPLACE INTO vera_thumbs(id,image) VALUES(?,?)').bind(i.id,i.image)));return json({saved:items.length});}
 if(!VERA_GENERATION.test(generation||''))return json({error:'Geração inválida.'},400);
 if(action==='rows'){const rows=body.rows;if(!Array.isArray(rows)||!rows.length||rows.length>500||!rows.every(r=>VERA_ID.test(r?.id||'')&&r.data&&typeof r.data==='object'))return json({error:'Linhas inválidas.'},400);const texts=rows.map(r=>JSON.stringify({...r.data,id:r.id}));if(texts.some(t=>t.length>16000))return json({error:'Linha grande demais.'},413);await db.batch(rows.map((r,i)=>db.prepare('INSERT OR REPLACE INTO vera_trees(generation,id,data) VALUES(?,?,?)').bind(generation,r.id,texts[i])));return json({saved:rows.length});}
 if(action==='commit'){const total=Number(body.total),found=await db.prepare('SELECT COUNT(*) n FROM vera_trees WHERE generation=?').bind(generation).first();if(!Number.isSafeInteger(total)||total<1||found.n!==total)return json({error:'Envio incompleto: '+found.n+' de '+body.total+' linhas.'},409);const set=(k,v)=>db.prepare('INSERT OR REPLACE INTO vera_meta(key,value) VALUES(?,?)').bind(k,String(v)),now=new Date().toISOString();const referencia=JSON.stringify(body.referencia&&typeof body.referencia==='object'?body.referencia:{});if(referencia.length>200000)return json({error:'Referência grande demais.'},413);await db.batch([set('generation',generation),set('updatedAt',now),set('total',total),set('referencia',referencia),db.prepare('DELETE FROM vera_trees WHERE generation<>?').bind(generation),db.prepare('DELETE FROM vera_thumbs WHERE id NOT IN (SELECT id FROM vera_trees WHERE generation=?)').bind(generation)]);return json({generation,total,updatedAt:now});}
 return json({error:'Ação desconhecida.'},400);
}catch(e){if(veraMissingTable(e))return json({error:'Aplique backend/vera-schema.sql no D1 antes do primeiro envio.'},503);return json({error:e.status?e.message:'Envio VERA temporariamente indisponível.'},e.status||503);}}
