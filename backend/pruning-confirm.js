// O inspetor recebe só os pontos de poda das rotas atribuídas a ele (postes dos vãos da rota ou a até 35 m da linha)
// e responde em cada ponto: existe (cadastros conferidos por ID), não existe mais ou não consegui verificar.
// As respostas ficam numa tabela própria; nenhum cadastro de árvore é alterado aqui.
const PRUNING_ANSWER_TABLES=[
 'CREATE TABLE IF NOT EXISTS campo_pruning_answers (id TEXT PRIMARY KEY, post TEXT NOT NULL, route_id TEXT, actor TEXT NOT NULL, actor_name TEXT, answer TEXT NOT NULL, trees INTEGER, reason TEXT, lat REAL, lon REAL, accuracy REAL, distance REAL, created_at TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS campo_pruning_answers_post ON campo_pruning_answers(post, created_at)',
 'CREATE TABLE IF NOT EXISTS campo_pruning_answer_links (answer_id TEXT PRIMARY KEY, tree_ids TEXT NOT NULL)'
];
const PRUNING_ANSWERS=new Set(['existe','nao_existe','nao_verificado']);
const PRUNING_NEAR_METRES=35,PRUNING_PROOF_METRES=40;
function pruningMetres(a,b){const r=6371008.8,rad=Math.PI/180,dLat=(b[1]-a[1])*rad,dLon=(b[0]-a[0])*rad,x=Math.sin(dLat/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dLon/2)**2;return 2*r*Math.asin(Math.min(1,Math.sqrt(x)));}
function pruningSegmentMetres(p,a,b){
 const k=Math.cos(p[1]*Math.PI/180)*111320,m=110540,ax=(a[0]-p[0])*k,ay=(a[1]-p[1])*m,bx=(b[0]-p[0])*k,by=(b[1]-p[1])*m,dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
 const t=l?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/l)):0;return Math.hypot(ax+t*dx,ay+t*dy);
}
// Agrupa as linhas do histórico MO PODA por poste: [sourceId,alimentador,chave,trecho,zona,situação,QTD,dia,lat,lon,OS]
function pruningPostsFromRows(rows,postId){
 const posts=new Map();
 for(const row of rows||[]){
  const post=postId(row?.[0]);if(!post)continue;
  if(!posts.has(post))posts.set(post,{post,feeder:String(row[1]||''),block:String(row[2]||''),section:String(row[3]||''),zone:String(row[4]||''),mo:0,orders:0,lastDay:'',pending:false,lat:null,lon:null});
  const p=posts.get(post),q=Number(row[6]);
  if(Number.isFinite(q)&&q>p.mo)p.mo=q;
  p.orders++;if(row[5]==='pendente')p.pending=true;
  if(typeof row[7]==='string'&&row[7]>p.lastDay)p.lastDay=row[7];
  if(p.lat===null&&Number.isFinite(row[8])&&Number.isFinite(row[9])){p.lat=row[8];p.lon=row[9];}
 }
 for(const p of posts.values())if(!p.mo)p.mo=1;
 return posts;
}
// Pontos esperados de cada rota: poste do vão (spans[].poles) ou ponto a até 35 m da linha do vão.
function pruningRoutePoints(routes,posts){
 const out=new Map(),add=(p,routeId,how)=>{if(!out.has(p.post))out.set(p.post,{...p,routes:[],how});const item=out.get(p.post);if(!item.routes.includes(routeId))item.routes.push(routeId);if(how==='poste')item.how='poste';};
 const located=[...posts.values()].filter(p=>p.lat!==null);
 for(const route of routes){
  const lines=[];
  for(const span of route.spans||[]){
   for(const pole of span.poles||[]){const post=String(pole).replace(/^226\s*-\s*/,'').replace(/^0+/,'');const p=posts.get(post);if(p)add(p,route.id,'poste');}
   if(Array.isArray(span.line)&&span.line.length>1)lines.push(span.line);
  }
  if(!lines.length)continue;
  let w=180,e=-180,s=90,n=-90;for(const line of lines)for(const [x,y] of line){w=Math.min(w,x);e=Math.max(e,x);s=Math.min(s,y);n=Math.max(n,y);}
  const pad=0.0005;
  for(const p of located){
   if(p.lon<w-pad||p.lon>e+pad||p.lat<s-pad||p.lat>n+pad||out.get(p.post)?.routes.includes(route.id))continue;
   const pt=[p.lon,p.lat];
   if(lines.some(line=>line.some((a,i)=>i&&pruningSegmentMetres(pt,line[i-1],a)<=PRUNING_NEAR_METRES)))add(p,route.id,'linha');
  }
 }
 return out;
}
async function pruningCheckTreeLinks(db,ids,trees,post,postId){
 if(!Array.isArray(ids)||!ids.length||ids.length>200||ids.length!==trees||
  ids.some(id=>!sharedId(id))||new Set(ids).size!==ids.length)
  throw sharedError('A quantidade de árvores precisa ser igual à lista de cadastros selecionados.',422);
 const {results}=await db.prepare(`SELECT chosen.value AS id,s.id AS shared_id,s.deleted,m.source_id AS merged,
   json_extract(s.data,'$.pole') AS shared_pole, json_extract(v.data,'$.poste') AS vera_pole,
   COALESCE(l.classification,'') AS classification
  FROM json_each(?) chosen
  LEFT JOIN shared_trees s ON s.id=chosen.value
  LEFT JOIN shared_merges m ON m.source_id=chosen.value
  LEFT JOIN campo_record_labels l ON l.tree_id=chosen.value
  LEFT JOIN vera_trees v ON substr(chosen.value,1,5)='vera-' AND v.id=substr(chosen.value,6) AND v.generation=(SELECT value FROM vera_meta WHERE key='generation')`)
  .bind(JSON.stringify(ids)).all();
 if(results.some(row=>row.deleted||row.merged||row.classification==='homologacao'||
   ((row.shared_id||row.vera_pole!=null)&&postId(row.shared_id?row.shared_pole:row.vera_pole)!==post)))
  throw sharedError('Uma das árvores selecionadas saiu deste poste ou da base ativa. Revise os vínculos.',422);
 if(results.some(row=>!row.shared_id&&row.vera_pole==null))throw sharedError('Aguardando sincronizar as árvores selecionadas.',409);
 return ids;
}
const pruningAnswerView=row=>({id:row.id,post:row.post,routeId:row.route_id,
 actor:row.actor,actorName:row.actor_name,answer:row.answer,trees:row.trees,
 ...(row.tree_ids&&{treeIds:JSON.parse(row.tree_ids)}),
 reason:row.reason,lat:row.lat,lon:row.lon,accuracy:row.accuracy,distance:row.distance,createdAt:row.created_at});
async function pruningLatestAnswers(db,posts=null){
 await db.batch(PRUNING_ANSWER_TABLES.map(sql=>db.prepare(sql)));
 const {results}=await db.prepare('SELECT a.*,l.tree_ids FROM campo_pruning_answers a LEFT JOIN campo_pruning_answer_links l ON l.answer_id=a.id ORDER BY a.created_at,a.rowid').all();
 const latest=new Map();
 for(const row of results)if(!posts||posts.has(row.post))latest.set(row.post,pruningAnswerView(row));
 return {latest,history:results.length};
}
async function pruningDataset(env){
 const stored=await env.LOGIN_GUARD.getWithMetadata(VERA_PROGRESS_PRUNING,'json');
 if(!stored.value?.rows)throw sharedError('Histórico MO PODA ainda não disponível.',404);
 return {rows:stored.value.rows,updatedAt:stored.metadata?.updatedAt||null,file:stored.value.file||null};
}
async function pruningConfirmAPI(request,env){
 try{
  const url=new URL(request.url),path=url.pathname,admin=isAdministrator(request,env),actor=env.CAMPO_USER?.id;
  const db=await adminDb(env),postId=CampoVeraProgress.pruningPostId;
  if(path==='/api/field/pruning-points'){
   if(request.method!=='GET')throw sharedError('Use GET.',405);
   if(!actor)throw sharedError('Entre com uma conta de inspetor.',403);
   await db.batch(ROUTE_TABLES.map(sql=>db.prepare(sql)));
   const [{results:routeRows},{results:returnRows}]=await Promise.all([
    db.prepare('SELECT data FROM campo_routes WHERE assignee=?').bind(actor).all(),
    db.prepare('SELECT data FROM campo_route_returns WHERE assignee=?').bind(actor).all()
   ]);
   const returned=new Set(returnRows.map(row=>JSON.parse(row.data).scopeId));
   const routes=visibleRoutes(routeRows.map(row=>JSON.parse(row.data)).filter(route=>!route.deletedAt)).filter(route=>!returned.has(route.campaign?.id||route.id)&&!routeIsTest(route));
   if(!routes.length)return json({points:[],routes:0,updatedAt:null});
   const data=await pruningDataset(env),posts=pruningPostsFromRows(data.rows,postId),points=pruningRoutePoints(routes,posts);
   const {latest}=await pruningLatestAnswers(db,points);
   return json({updatedAt:data.updatedAt,routes:routes.length,points:[...points.values()].map(p=>({post:p.post,feeder:p.feeder,block:p.block,section:p.section,zone:p.zone,mo:p.mo,orders:p.orders,lastDay:p.lastDay,pending:p.pending,lat:p.lat,lon:p.lon,routes:p.routes,how:p.how,answer:latest.get(p.post)||null}))});
  }
  if(path==='/api/field/pruning-answer'){
   if(request.method!=='POST')throw sharedError('Use POST.',405);
   if(!actor)throw sharedError('Entre com uma conta de inspetor.',403);
   const input=await sharedBody(request,26000),post=postId(input?.post),answer=String(input?.answer||'');
   const id=String(input?.id||''),routeId=input?.routeId?String(input.routeId):null;
   if(!/^[A-Za-z0-9_-]{8,80}$/.test(id)||!post||!PRUNING_ANSWERS.has(answer)||routeId&&!CampoRoutes.identifier(routeId))throw sharedError('Resposta do ponto inválida.');
   const reason=String(input.reason||'').trim().slice(0,240),trees=answer==='existe'?Math.max(0,Math.min(200,Math.round(Number(input.trees)||0))):0;
   const lat=Number(input.lat),lon=Number(input.lon),accuracy=Number(input.accuracy);
   const data=await pruningDataset(env),posts=pruningPostsFromRows(data.rows,postId),point=posts.get(post);
   if(!point)throw sharedError('Esse poste não está nos pontos de poda.',404);
   let distance=null;
   if(Number.isFinite(lat)&&Number.isFinite(lon)&&point.lat!==null)distance=Math.round(pruningMetres([lon,lat],[point.lon,point.lat]));
   // "Não existe mais" só vale com o aparelho no local: GPS a até 40 m do ponto e precisão de até 30 m.
   if(answer==='nao_existe'&&(distance===null||distance>PRUNING_PROOF_METRES||!Number.isFinite(accuracy)||accuracy>30))
    throw sharedError(`Para confirmar que não existe mais, esteja a até ${PRUNING_PROOF_METRES} m do ponto com GPS preciso (até 30 m).`,422);
   if(answer==='nao_verificado'&&reason.length<3)throw sharedError('Informe o motivo de não conseguir verificar.');
   await db.batch(PRUNING_ANSWER_TABLES.map(sql=>db.prepare(sql)));
   const byId=db.prepare('SELECT a.*,l.tree_ids FROM campo_pruning_answers a LEFT JOIN campo_pruning_answer_links l ON l.answer_id=a.id WHERE a.id=? AND a.actor=?').bind(id,actor);
   const previous=await byId.first();
   if(previous)return json({answer:pruningAnswerView(previous)},201);
   // Respostas antigas na fila continuam válidas. O formulário atual envia sempre os IDs.
   const ids=answer==='existe'&&input.treeIds!==undefined
    ?await pruningCheckTreeLinks(db,input.treeIds,trees,post,postId):null;
   const createdAt=new Date().toISOString();
   const insert=db.prepare('INSERT OR IGNORE INTO campo_pruning_answers (id,post,route_id,actor,actor_name,answer,trees,reason,lat,lon,accuracy,distance,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id,post,routeId,actor,env.CAMPO_USER?.name||'',answer,trees,reason||null,Number.isFinite(lat)?lat:null,Number.isFinite(lon)?lon:null,Number.isFinite(accuracy)?accuracy:null,distance,createdAt);
   const statements=[insert];
   if(ids)statements.push(db.prepare('INSERT OR IGNORE INTO campo_pruning_answer_links (answer_id,tree_ids) SELECT id,? FROM campo_pruning_answers WHERE id=? AND actor=?')
    .bind(JSON.stringify(ids),id,actor));
   await db.batch(statements);
   const saved=await byId.first();
   if(!saved)throw sharedError('Esta confirmação já foi recebida com outra conta.',422);
   return json({answer:pruningAnswerView(saved)},201);
  }
  if(path==='/api/vera/pruning-answers'){
   if(request.method!=='GET')throw sharedError('Use GET.',405);
   if(!admin)throw sharedError('Acompanhamento VERA restrito ao administrador.',403);
   await db.batch(ROUTE_TABLES.map(sql=>db.prepare(sql)));
   const [{latest,history},{results:routeRows},{results:closedRows},{results:returnRows},{results:users}]=await Promise.all([
    pruningLatestAnswers(db),
    db.prepare('SELECT data FROM campo_routes').all(),
    db.prepare("SELECT DISTINCT route_id FROM campo_route_visits WHERE json_extract(data,'$.closeRoute')=1").all(),
    db.prepare('SELECT data FROM campo_route_returns').all(),
    db.prepare('SELECT id,name FROM campo_users').all().catch(()=>({results:[]}))
   ]);
   const names=new Map(users.map(u=>[u.id,u.name])),closed=new Set(closedRows.map(r=>r.route_id)),returned=new Set(returnRows.map(r=>JSON.parse(r.data).scopeId));
   const routes=visibleRoutes(routeRows.map(row=>JSON.parse(row.data)).filter(route=>!route.deletedAt&&!routeIsTest(route)));
   let points=new Map();
   try{const data=await pruningDataset(env);points=pruningRoutePoints(routes,pruningPostsFromRows(data.rows,postId));}catch{}
   return json({answers:[...latest.values()],history,routes:routes.map(route=>({id:route.id,name:route.name||'',assignee:route.assignee,assigneeName:names.get(route.assignee)||route.operator||'',closed:closed.has(route.id)||returned.has(route.campaign?.id||route.id),createdAt:route.createdAt||null})),
    routePosts:[...points.values()].map(p=>[p.post,p.routes])});
  }
  throw sharedError('Rota de confirmação desconhecida.',404);
 }catch(error){return json({error:error.status?error.message:'Não foi possível concluir a confirmação do ponto.'},error.status||500);}
}
