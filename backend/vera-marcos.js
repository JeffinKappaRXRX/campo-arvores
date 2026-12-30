// Marcos do template VERA. Cada extração registrada guarda quais árvores foram; a seguinte leva só as que ainda não foram.
// Tabelas próprias: nada aqui altera shared_trees, vera_* ou a exportação completa que já existe.
const VERA_MARCOS_TABLES=[
 `CREATE TABLE IF NOT EXISTS campo_vera_marcos(id TEXT PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('inicial','extracao')),
  taken_at TEXT NOT NULL,created_at TEXT NOT NULL,actor TEXT NOT NULL,total INTEGER NOT NULL,info TEXT NOT NULL,undone_at TEXT,undone_by TEXT)`,
 'CREATE TABLE IF NOT EXISTS campo_vera_enviadas(tree_id TEXT PRIMARY KEY,marco_id TEXT NOT NULL,pos INTEGER NOT NULL,data TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS campo_vera_enviadas_marco ON campo_vera_enviadas(marco_id,pos)'
];
// Colunas do template comparadas para achar árvore que mudou depois de enviada. Índices do cabeçalho padrão.
const VERA_MARCOS_FIELDS=[[1,'Espécie'],[3,'Latitude'],[2,'Longitude'],[4,'Altura (m)'],[6,'Poste'],[7,'DT BT (cm)'],[8,'DT MT (cm)'],[9,'DT AT (cm)'],[12,'DAP (cm)'],[16,'Alimentador']];
async function veraMarcosReady(db){for(const sql of VERA_MARCOS_TABLES)await db.prepare(sql).run();}
async function veraMarcosList(db){
 const {results}=await db.prepare('SELECT * FROM campo_vera_marcos ORDER BY created_at DESC,rowid DESC LIMIT 200').all();
 return results.map(row=>({id:row.id,kind:row.kind,takenAt:row.taken_at,createdAt:row.created_at,actor:row.actor,total:row.total,undoneAt:row.undone_at,undoneBy:row.undone_by,...JSON.parse(row.info)}));
}
const veraMarcosActive=list=>list.filter(marco=>!marco.undoneAt);
const veraMarcosPublic=marco=>{const {headers,...rest}=marco;return {...rest,arquivo:Boolean(headers)};};
// Cadastro mesclado continua sendo a mesma árvore: a família toda conta como enviada.
async function veraMarcosFamily(db){
 const {results}=await db.prepare('SELECT source_id,target_id FROM shared_merges').all(),links=new Map(results.map(row=>[row.source_id,row.target_id]));
 return id=>{for(let depth=0;depth<32&&links.has(id);depth++)id=links.get(id);return id;};
}
// O parque como o servidor o tinha em uma data: shared_changes guarda cada versão com a hora em que ela chegou.
async function veraMarcosPast(env,db,at){
 const data=await controlUniverse(env,false,true),labels=new Map(data.records.map(r=>[r.id,r.adminClassification]));
 const [{results},known]=await Promise.all([
  db.prepare('SELECT c.tree_id,c.data,c.version,c.deleted,c.pending,c.updated_at,c.actor FROM shared_changes c JOIN (SELECT MAX(seq) seq FROM shared_changes WHERE updated_at<=? GROUP BY tree_id) m ON m.seq=c.seq').bind(at).all(),
  db.prepare('SELECT id FROM shared_trees').all()
 ]);
 const shared=new Set(known.results.map(row=>row.id)),alive=results.filter(row=>!row.deleted);
 return {...data,deletedIds:results.filter(row=>row.deleted).map(row=>row.tree_id),records:[
  ...alive.map(row=>({...sharedView(row),adminClassification:labels.get(row.tree_id)||''})),
  ...data.records.filter(r=>!shared.has(r.id)&&!(Date.parse(r.createdAt)>Date.parse(at)))
 ]};
}
function veraMarcosOptions(params){
 const from=params.get('from')||'',to=params.get('to')||'',selected=new Set(params.getAll('column'));
 const columns=CONTROL_EXPORT_COLUMNS.filter(([key])=>selected.has(key)),idMode=params.get('idMode')??'empty',unit=params.get('distanceUnit')??'cm';
 if(columns.length!==selected.size)throw sharedError('Coluna opcional inválida.');
 if([from,to].some(day=>day&&!/^\d{4}-\d{2}-\d{2}$/.test(day))||(from&&to&&from>to))throw sharedError('Período inválido.');
 if(!['original','pole','empty'].includes(idMode)||!['m','cm'].includes(unit))throw sharedError('Opção de exportação inválida.');
 return {from,to,columns,idMode,unit};
}
async function veraMarcosPark(env,data,params=new URLSearchParams(),manifest=false){
 const rows=await controlParkExportRows(env,data,params,manifest);
 return rows.sort((a,b)=>String(a.externalId||a.id).localeCompare(String(b.externalId||b.id),'pt-BR',{numeric:true}));
}
const veraMarcosArchive=data=>new Map(data.archiveRecords.map(record=>[record.id,record]));
// Retrato da linha do template, sempre em centímetros, para comparar depois.
function veraMarcosPictures(rows,data){
 const {all}=controlExportTable(rows,{columns:[],idMode:'empty',unit:'cm',archive:veraMarcosArchive(data),manifest:true});
 return new Map(all.map(row=>[row.id,row.values]));
}
async function veraMarcosSent(db){
 const {results}=await db.prepare('SELECT tree_id FROM campo_vera_enviadas').all(),family=await veraMarcosFamily(db);
 return {family,sent:new Set(results.map(row=>family(row.tree_id))),total:results.length};
}
// Mesma espécie a até 3 m de uma árvore já enviada: vai no arquivo, mas aparece para conferência.
function veraMarcosNear(fresh,sentRows){
 const point=r=>({id:r.id,especies:r.species,lat:Number(r.lat),lon:Number(r.lon)}),valid=r=>sharedCoordinate(r.lat,90)&&sharedCoordinate(r.lon,180);
 const found=CampoRisco.duplicatas(fresh.filter(valid).map(point),sentRows.filter(valid).map(point).map(p=>({...p,pontos:[{lat:p.lat,lon:p.lon}]})),3);
 return fresh.filter(r=>found.has(r.id)).map(r=>({id:r.id,especie:r.species||'',poste:String(r.pole||''),alimentador:r.feeder||'',igualA:found.get(r.id).id,metros:Math.round(found.get(r.id).m*10)/10}));
}
// Prévia feita por imagem do Street View: segue a regra do painel e deixa de ser prévia quando alguém da equipe atualiza a ficha.
const veraMarcosPreview=(r,record)=>{const actor=record?.sharedActor||record?.lastInspector||record?.inspector;return /^sv_/.test(r.id)&&(!actor||/^administrador/i.test(actor));};
async function veraMarcosNew(env,db,params){
 const options=veraMarcosOptions(params),active=veraMarcosActive(await veraMarcosList(db));
 if(!active.length)throw sharedError('Defina primeiro o marco inicial: qual foi a última extração enviada ao VERA.',409);
 const data=await controlUniverse(env,false,true),{family,sent}=await veraMarcosSent(db);
 const everything=await veraMarcosPark(env,data,new URLSearchParams(),true),pending=everything.filter(r=>!sent.has(family(r.id)));
 const chosen=new Set([...params.keys()].some(key=>key==='parkQuery'||key.startsWith('park.'))?(await veraMarcosPark(env,data,params)).map(r=>r.id):pending.map(r=>r.id));
 const records=new Map(data.records.map(r=>[r.id,r])),preview=r=>veraMarcosPreview(r,records.get(r.id)),onlyChecked=params.get('previas')==='0';
 const rows=pending.filter(r=>{
  if(!chosen.has(r.id)||onlyChecked&&preview(r))return false;
  const day=controlExportDay(r.createdAt);
  return (!options.from&&!options.to)||Boolean(day&&(!options.from||day>=options.from)&&(!options.to||day<=options.to));
 });
 const {headers,all,counts}=controlExportTable(rows,{...options,archive:veraMarcosArchive(data),manifest:true}),pictures=veraMarcosPictures(rows,data);
 return {base:active[0].id,headers,unit:options.unit,counts,driveAvailable:data.archive.available,pendentes:pending.length,previas:pending.filter(preview).length,
  repetidas:veraMarcosNear(rows,everything.filter(r=>sent.has(family(r.id)))),
  rows:all.map(row=>({...row,retrato:pictures.get(row.id)}))};
}
function veraMarcosInsert(db,marco,entries){
 const chunks=[];let part=[],size=0;
 entries.forEach((entry,pos)=>{const text=JSON.stringify({id:entry.id,pos,data:JSON.stringify(entry.data)});if(size&&size+text.length>700000){chunks.push(part);part=[];size=0;}part.push(text);size+=text.length;});
 if(part.length)chunks.push(part);
 return [
  db.prepare('INSERT INTO campo_vera_marcos(id,kind,taken_at,created_at,actor,total,info) VALUES(?,?,?,?,?,?,?)').bind(marco.id,marco.kind,marco.takenAt,marco.createdAt,marco.actor,entries.length,JSON.stringify(marco.info)),
  // INSERT simples de propósito: se alguma árvore já tiver ido em outro marco, nada desta extração é gravado.
  ...chunks.map(chunk=>db.prepare("INSERT INTO campo_vera_enviadas(tree_id,marco_id,pos,data) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.pos'),json_extract(value,'$.data') FROM json_each(?)").bind(marco.id,'['+chunk.join(',')+']'))
 ];
}
const veraMarcosActor=env=>String(env.CAMPO_USER?.name||env.CAMPO_USER?.username||'Administrador').slice(0,120);
async function veraMarcosSave(db,marco,entries){
 try{await db.batch(veraMarcosInsert(db,marco,entries));}
 catch(error){
  if(!/unique|constraint/i.test(String(error?.message||error)))throw error;
  if(await db.prepare('SELECT id FROM campo_vera_marcos WHERE id=?').bind(marco.id).first())return;
  throw sharedError('Alguma destas árvores já foi em outra extração. Gere de novo para levar só as que faltam.',409);
 }
}
async function veraMarcosRegister(env,db,body){
 const {id,base,headers,rows,options}=body||{},list=await veraMarcosList(db);
 if(!sharedId(id)||!Array.isArray(headers)||headers.length<17||headers.length>60||!Array.isArray(rows)||!rows.length||rows.length>20000
  ||new Set(rows.map(row=>row?.id)).size!==rows.length||rows.some(row=>!sharedId(row?.id)||!Array.isArray(row.values)||row.values.length!==headers.length||!Array.isArray(row.retrato)||!Array.isArray(row.photos)))
  throw sharedError('Extração inválida. Gere o arquivo de novo.');
 // Reenvio da mesma confirmação, por queda de conexão, não cria outro marco.
 const repeated=list.find(marco=>marco.id===id);if(repeated)return veraMarcosPublic(repeated);
 const active=veraMarcosActive(list);
 if(!active.length||active[0].id!==base)throw sharedError('Outra extração foi registrada enquanto este arquivo era montado. Gere de novo.',409);
 const {family,sent}=await veraMarcosSent(db);
 if(rows.some(row=>sent.has(family(row.id))))throw sharedError('Alguma destas árvores já foi em outra extração. Gere de novo para levar só as que faltam.',409);
 const now=new Date().toISOString(),info={headers:headers.map(String),unit:options?.unit==='m'?'m':'cm',formato:options?.formato==='csv'?'csv':'zip',filtro:String(options?.filtro||'').slice(0,300)};
 await veraMarcosSave(db,{id,kind:'extracao',takenAt:now,createdAt:now,actor:veraMarcosActor(env),info},rows.map(row=>({id:row.id,data:{retrato:row.retrato,values:row.values,photos:row.photos}})));
 return veraMarcosPublic((await veraMarcosList(db)).find(marco=>marco.id===id));
}
// Casa linhas sem ID com as árvores: até 2 m, uma linha para cada árvore. Espécie ou poste diferente perde para quem coincide.
const veraMarcosNumber=v=>String(v??'').trim()===''?NaN:Number(String(v).replace(',','.'));
const veraMarcosMetres=(a,b)=>Math.hypot((a.lat-b.lat)*111195,(a.lon-b.lon)*111195*Math.cos(a.lat*Math.PI/180));
const veraMarcosText=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
function veraMarcosMatch(lines,rows,used){
 const cell=.0001,grid=new Map(),key=(a,b)=>a+':'+b,at=v=>Math.floor(v/cell),other=(a,b)=>a&&b&&a!==b?10:0,pairs=[],seen=new Set();
 for(const r of rows){if(!sharedCoordinate(r.lat,90)||!sharedCoordinate(r.lon,180))continue;const p={id:r.id,lat:Number(r.lat),lon:Number(r.lon),species:veraMarcosText(r.species),pole:veraMarcosText(r.pole)},k=key(at(p.lat),at(p.lon));grid.set(k,[...(grid.get(k)||[]),p]);}
 lines.forEach((line,i)=>{
  const p={lat:veraMarcosNumber(line.lat),lon:veraMarcosNumber(line.lon)};if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon))return;
  for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const t of grid.get(key(at(p.lat)+a,at(p.lon)+b))||[]){const m=veraMarcosMetres(p,t);if(m<=2){seen.add(i);pairs.push({i,id:t.id,cost:m+other(veraMarcosText(line.especie),t.species)+other(veraMarcosText(line.poste),t.pole)});}}
 });
 const done=new Set();
 for(const {i,id} of pairs.sort((a,b)=>a.cost-b.cost)){if(done.has(i)||used.has(id))continue;done.add(i);used.add(id);}
 // Sem par nenhum: não está na base. Com par já ocupado: a mesma árvore aparece mais de uma vez no arquivo.
 return {missing:lines.filter((_,i)=>!seen.has(i)),repeated:lines.filter((_,i)=>seen.has(i)&&!done.has(i))};
}
// Marco inicial: pelo arquivo da última extração (IDs e posições) ou, sem ele, pelo parque como estava naquela hora.
async function veraMarcosStart(env,db,body){
 const time=Date.parse(body?.takenAt),lines=body?.linhas;
 if(!Number.isFinite(time)||time>Date.now()+60000||time<Date.parse('2026-01-01T00:00:00Z'))throw sharedError('Informe a data e a hora da última extração.');
 if(lines!==undefined&&(!Array.isArray(lines)||!lines.length||lines.length>20000||lines.some(line=>!line||typeof line!=='object')))throw sharedError('O arquivo não tem árvores para conferir.');
 if(veraMarcosActive(await veraMarcosList(db)).length)throw sharedError('O marco inicial já foi definido.',409);
 const at=new Date(time).toISOString(),past=await veraMarcosPast(env,db,at),pastRows=await veraMarcosPark(env,past),pictures=veraMarcosPictures(pastRows,past);
 const nowData=await controlUniverse(env,false,true),nowRows=await veraMarcosPark(env,nowData),nowIds=new Set(nowRows.map(r=>r.id)),nowPictures=veraMarcosPictures(nowRows,nowData),family=await veraMarcosFamily(db);
 const ids=new Set(),accepted=body?.aceitas===true;let missing=[],repeated=[],pending=[];
 if(lines){
  const places=new Map([...nowRows,...pastRows].map(r=>[r.id,r])),rest=[];
  // O número da coluna ID pode ser do próprio VERA. Só vale como da base VERA se a posição não desmentir.
  const near=(line,id)=>{const r=places.get(id),p={lat:veraMarcosNumber(line.lat),lon:veraMarcosNumber(line.lon)};return ![p.lat,p.lon].every(Number.isFinite)||veraMarcosMetres(p,{lat:Number(r.lat),lon:Number(r.lon)})<=30;};
  const direct=line=>{const id=String(line.id||'').trim();return !sharedId(id)?'':places.has(id)?id:places.has('vera-'+id)&&near(line,'vera-'+id)?'vera-'+id:line.certo===true?(/^\d+(-\d+)?$/.test(id)?'vera-'+id:id):'';};
  for(const line of lines){const id=direct(line);if(!id)rest.push(line);else if(ids.has(id))repeated.push(line);else ids.add(id);}
  const result=veraMarcosMatch(rest,[...places.values()],ids);missing=result.missing;repeated=repeated.concat(result.repeated);
  // Lista do que o VERA aceitou: tudo o que estava no app e não está nela, inclusive da base antiga, volta a sair.
  if(accepted){
   const got=new Set([...ids].map(family));pending=pastRows.filter(r=>!got.has(family(r.id)));
  }
 }else{
  for(const row of pastRows)ids.add(row.id);
  // Cadastro ativo naquela hora e mesclado depois também foi no arquivo.
  for(const r of past.records)if(family(r.id)!==r.id&&!r.archiveCleanupPending&&!r.baseline&&r.adminClassification!=='homologacao')ids.add(r.id);
 }
 const sent=new Set([...ids].map(family)),fresh=nowRows.filter(r=>!sent.has(family(r.id))),meta=await veraMeta(db);
 // Sem a hora exata, quem chegou ao servidor no próprio dia da extração é o que pode mudar de lado.
 const day=controlDay(at),dayRows=new Map([...pastRows,...nowRows].map(r=>[r.id,r])),arrivals=(await db.prepare('SELECT tree_id,MIN(updated_at) first FROM shared_changes GROUP BY tree_id').all()).results
  .filter(row=>controlDay(row.first)===day&&dayRows.has(row.tree_id)).sort((a,b)=>a.first<b.first?-1:1);
 const limit=Date.parse(at),changed=[...ids].filter(id=>pictures.has(id)&&nowPictures.has(id)&&veraMarcosDiff(pictures.get(id),nowPictures.get(id)).length);
 return {at,ids:[...ids],pictures:id=>pictures.get(id)||nowPictures.get(id)||null,resumo:{
  takenAt:at,origem:accepted&&lines?'vera':lines?'arquivo':'data',linhas:lines?.length??null,total:ids.size,
  baseVera:[...ids].filter(id=>id.startsWith('vera-')).length,campo:[...ids].filter(id=>!id.startsWith('vera-')).length,
  foraDoParque:[...ids].filter(id=>!nowIds.has(id)&&!nowIds.has(family(id))).length,
  naoEncontradas:missing.length,exemplos:missing.slice(0,20).map(line=>({poste:String(line.poste??'').slice(0,40),especie:String(line.especie??'').slice(0,80)})),
  repetidasNoArquivo:repeated.length,exemplosRepetidas:repeated.slice(0,20).map(line=>({poste:String(line.poste??'').slice(0,40),especie:String(line.especie??'').slice(0,80)})),
  aReenviar:pending.map(r=>({id:r.id,especie:String(r.species||'').slice(0,80),poste:String(r.pole||'').slice(0,40),alimentador:r.feeder||''})),
  novas:fresh.length,chegaramDepois:fresh.filter(r=>Date.parse(r.createdAt)<=limit).length,alteradas:changed.length,
  mesmoDia:arrivals.map(({tree_id:id,first})=>{const r=dayRows.get(id);return {id,chegou:first,enviada:sent.has(family(id)),especie:String(r.species||'').slice(0,80),poste:String(r.pole||'').slice(0,40),alimentador:r.feeder||'',inspetor:controlInspector(r)};}),
  baseMudou:Boolean(meta.updatedAt&&Date.parse(meta.updatedAt)>limit)
 }};
}
const veraMarcosEmpty=v=>v===null||v===undefined||v==='';
function veraMarcosDiff(before,after){
 return VERA_MARCOS_FIELDS.filter(([i])=>{
  const a=before[i],b=after[i];
  if(veraMarcosEmpty(a)&&veraMarcosEmpty(b))return false;
  // Coordenada só conta como mudança a partir de cerca de 1 m.
  const tolerance=i===2||i===3?1e-5:1e-6;
  return Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&!veraMarcosEmpty(a)&&!veraMarcosEmpty(b)?Math.abs(Number(a)-Number(b))>tolerance:String(a??'').trim()!==String(b??'').trim();
 });
}
async function veraMarcosChanged(env,db){
 const data=await controlUniverse(env,false,true),rows=await veraMarcosPark(env,data),pictures=veraMarcosPictures(rows,data),byId=new Map(rows.map(r=>[r.id,r]));
 const {results}=await db.prepare('SELECT tree_id,data FROM campo_vera_enviadas').all(),list=[];
 for(const row of results){
  const before=JSON.parse(row.data).retrato,now=pictures.get(row.tree_id);
  if(!before||!now)continue;
  const fields=veraMarcosDiff(before,now);if(!fields.length)continue;
  const r=byId.get(row.tree_id);
  list.push({id:row.tree_id,treeId:String(r.treeId??r.id),poste:now[6],alimentador:now[16],especie:now[1],campos:fields.map(([i,label])=>({campo:label,antes:before[i]??'',agora:now[i]??''}))});
 }
 return {total:list.length,arvores:list.sort((a,b)=>String(a.alimentador).localeCompare(String(b.alimentador))||String(a.poste).localeCompare(String(b.poste)))};
}
async function veraMarcosAPI(request,env,db){
 const u=new URL(request.url),action=u.pathname.slice('/api/control/vera-marcos'.length).replace(/^\//,''),post=request.method==='POST';
 if(!post&&request.method!=='GET')throw sharedError('Use GET ou POST.',405);
 await veraMarcosReady(db);
 if(!post){
  if(action==='')return json({marcos:(await veraMarcosList(db)).map(veraMarcosPublic)});
  if(action==='novas')return json(await veraMarcosNew(env,db,u.searchParams));
  if(action==='alteradas')return json(await veraMarcosChanged(env,db));
  if(action==='arquivo'){
   const marco=(await veraMarcosList(db)).find(item=>item.id===u.searchParams.get('id'));
   if(!marco||marco.undoneAt||!marco.headers)throw sharedError('Esta extração não tem arquivo guardado aqui.',404);
   const {results}=await db.prepare('SELECT tree_id,data FROM campo_vera_enviadas WHERE marco_id=? ORDER BY pos').bind(marco.id).all();
   return json({headers:marco.headers,unit:marco.unit,counts:{missing:0,review:0,adjustable:0},driveAvailable:true,takenAt:marco.takenAt,
    rows:results.map(row=>{const {values,photos}=JSON.parse(row.data);return {id:row.tree_id,values,photos};})});
  }
  throw sharedError('Consulta não encontrada.',404);
 }
 const body=await sharedBody(request,24000000);
 if(action==='registrar'){const marco=await veraMarcosRegister(env,db,body);await realtimePublish(env,'vera-marcos');return json({marco});}
 if(action==='inicial/previa')return json((await veraMarcosStart(env,db,body)).resumo);
 if(action==='inicial'){
  const start=await veraMarcosStart(env,db,body);
  if(body.total!==start.ids.length)throw sharedError('A base mudou desde a conferência. Confira os números de novo antes de gravar.',409);
  if(!start.ids.length)throw sharedError('Nenhuma árvore encontrada para o marco inicial.');
  const id=crypto.randomUUID(),marco={id,kind:'inicial',takenAt:start.at,createdAt:new Date().toISOString(),actor:veraMarcosActor(env),info:{origem:start.resumo.origem,arquivoNome:String(body.arquivo||'').slice(0,160),naoEncontradas:start.resumo.naoEncontradas}};
  await veraMarcosSave(db,marco,start.ids.map(tree=>({id:tree,data:{retrato:start.pictures(tree)}})));
  await realtimePublish(env,'vera-marcos');return json({marco:veraMarcosPublic((await veraMarcosList(db)).find(item=>item.id===id))});
 }
 // Árvores que o VERA recusou voltam para a próxima extração, sem desfazer o marco das que entraram.
 if(action==='devolver'){
  const marco=veraMarcosActive(await veraMarcosList(db)).find(item=>item.id===body?.id),trees=body?.arvores;
  if(!marco)throw sharedError('Marco não encontrado.',404);
  if(!Array.isArray(trees)||!trees.length||trees.length>20000||new Set(trees).size!==trees.length||!trees.every(sharedId))throw sharedError('Informe as árvores que deram erro.');
  const list=JSON.stringify(trees),{n}=await db.prepare('SELECT COUNT(*) n FROM campo_vera_enviadas WHERE marco_id=? AND tree_id IN (SELECT value FROM json_each(?))').bind(marco.id,list).first();
  if(n!==trees.length)throw sharedError('Alguma destas árvores não está neste marco. Nada foi alterado.',409);
  const now=new Date().toISOString();
  await db.batch([
   db.prepare('DELETE FROM campo_vera_enviadas WHERE marco_id=? AND tree_id IN (SELECT value FROM json_each(?))').bind(marco.id,list),
   db.prepare("UPDATE campo_vera_marcos SET total=(SELECT COUNT(*) FROM campo_vera_enviadas WHERE marco_id=campo_vera_marcos.id),info=json_set(info,'$.devolvidas',COALESCE(json_extract(info,'$.devolvidas'),0)+?,'$.devolvidasEm',?,'$.devolvidasPor',?) WHERE id=?").bind(n,now,veraMarcosActor(env),marco.id)
  ]);
  await realtimePublish(env,'vera-marcos');return json({marco:veraMarcosPublic((await veraMarcosList(db)).find(item=>item.id===marco.id))});
 }
 if(action==='desfazer'){
  const active=veraMarcosActive(await veraMarcosList(db));
  if(!active.length||active[0].id!==body?.id)throw sharedError('Só o marco mais recente pode ser desfeito.',409);
  await db.batch([
   db.prepare('DELETE FROM campo_vera_enviadas WHERE marco_id=?').bind(active[0].id),
   db.prepare('UPDATE campo_vera_marcos SET undone_at=?,undone_by=? WHERE id=? AND undone_at IS NULL').bind(new Date().toISOString(),veraMarcosActor(env),active[0].id)
  ]);
  await realtimePublish(env,'vera-marcos');return json({marcos:(await veraMarcosList(db)).map(veraMarcosPublic)});
 }
 throw sharedError('Ação não encontrada.',404);
}
