let routeReferenceReady=false;
const routeReferenceURL='/api/routes/reference';
async function centralRouteReference(){
 if(!/\.pages\.dev$/.test(self.location.hostname))return null;
 const response=await fetch(routeReferenceURL,{cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Complemento VERA central indisponível (HTTP '+response.status+').');
 return response.blob();
}
async function referenceFile(file){
 const db=await new Promise((resolve,reject)=>{
  const open=indexedDB.open('campo-mt-reference',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('files');
  open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
 });
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('files',file?'readwrite':'readonly'),store=tx.objectStore('files');
  const request=file?store.put(file,'primary'):store.get('primary');
  tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
async function loadRouteReference(file){
 if(!sourceDb)throw Error('Abra a base de rede antes de vincular o complemento VERA.');
 if(routeReferenceReady&&!file)return;
 const cached=file||await referenceFile();
 const stored=cached||await centralRouteReference();
 if(!stored)return;
 if(stored.size>6000000)throw Error('Selecione o arquivo .json.gz de referência da rede MT.');
 const data=fflate.strFromU8(fflate.gunzipSync(new Uint8Array(await stored.arrayBuffer())));
 const list=JSON.parse(data);
 if(!Array.isArray(list)||!list.length||list.length>500000||list.some(row=>!Array.isArray(row)||row.length!==7||!/^\d+$/.test(row[0])||
   row.slice(0,6).some(value=>typeof value!=='string'||value.length>100)||!Number.isFinite(row[6])||row[6]<0))throw Error('Arquivo de referência inválido.');
 sourceDb.exec('CREATE TEMP TABLE IF NOT EXISTS campo_mt_ref (id TEXT PRIMARY KEY,feeder TEXT,locality TEXT,zone TEXT,section TEXT,block TEXT,metres REAL) WITHOUT ROWID');
 sourceDb.exec('BEGIN');
 try{
  sourceDb.exec('DELETE FROM campo_mt_ref');
  sourceDb.exec({sql:"INSERT INTO campo_mt_ref SELECT value->>0,value->>1,value->>2,value->>3,value->>4,value->>5,value->>6 FROM json_each(?)",bind:[data]});
  sourceDb.exec('COMMIT');
 }catch(e){sourceDb.exec('ROLLBACK');throw e;}
 routeReferenceReady=true;
 if(file||!cached)await referenceFile(stored).catch(()=>{});
 return list.length;
}
async function loadSqliteBinary(){
 const parts=await Promise.all([1,2].map(async n=>{const r=await fetch('vendor/sqlite3.wasm.gz.part'+n);if(!r.ok)throw Error('Componente GPKG indisponível: '+r.status);return new Uint8Array(await r.arrayBuffer());}));
 const zipped=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const part of parts){zipped.set(part,offset);offset+=part.length;}
 return fflate.gunzipSync(zipped).buffer;
}
importScripts('vendor/sqlite3.js','vendor/proj4.js','vendor/fflate.js','gpkg-reader.js','network-profile.js','bt-feeder-lookup.js');
let sqlite,pool,sourceDb,indexDb,zipFile,zipEntries=[],cancelled=false,currentPath,currentIndex,currentLayers=[],currentMapping={};
const q=s=>'"'+s.replace(/"/g,'""')+'"';
let poolPaused=false,packageLockRelease=null,packageLockTask=null,packageLockHeld=false;
function packageBusyError(){const e=Error('A base da rede está aberta em outra aba ou janela. Feche as outras abas do Campo e toque em Retomar acesso à rede.');e.code='CAMPO_PACKAGE_BUSY';return e;}
async function acquirePackageLock(){
 if(packageLockHeld||typeof navigator==='undefined'||!navigator.locks?.request)return;
 let decided;const admission=new Promise(resolve=>decided=resolve);
 packageLockTask=navigator.locks.request('campo-gpkg-opfs-exclusive',{ifAvailable:true},async lock=>{if(!lock){decided(false);return;}packageLockHeld=true;decided(true);await new Promise(resolve=>packageLockRelease=resolve);}).catch(()=>{decided(false);});
 if(!await admission)throw packageBusyError();
}
async function releasePackageLock(){if(packageLockRelease)packageLockRelease();packageLockRelease=null;packageLockHeld=false;if(packageLockTask){await packageLockTask.catch(()=>{});packageLockTask=null;}}
async function engine(){
 if(pool&&!poolPaused)return;
 await acquirePackageLock();
 try{if(pool){await pool.unpauseVfs();poolPaused=false;return;}if(!sqlite)sqlite=await sqlite3InitModule({wasmBinary:await loadSqliteBinary(),print:()=>{},printErr:()=>{}});pool=await sqlite.installOpfsSAHPoolVfs({name:'campo-gpkg',directory:'.campo-gpkg',initialCapacity:12});await pool.reserveMinimumCapacity?.(12);}
 catch(e){await releasePackageLock();throw e;}
}
async function pausePackage(){close();if(pool&&!poolPaused){pool.pauseVfs();poolPaused=true;}await releasePackageLock();postMessage({action:'paused'});}
function rows(db,sql,bind=[]){return db.exec({sql,bind,rowMode:'object',returnValue:'resultRows'});}
function packageFeeder(layer,row,mapping){const field=(layer.mapping||mapping).feeder,raw=field?row[field]:null,isBt=String(layer.classification||layer.table_name||'').toUpperCase().includes('BT');if(raw!==null&&raw!==undefined&&String(raw).trim()!==''&&(!isBt||typeof CampoBtFeeder==='undefined'||CampoBtFeeder.isFeeder(raw)))return String(raw).trim();return typeof CampoBtFeeder!=='undefined'?CampoBtFeeder.lookup({...row,_class:layer.classification,_layer:layer.table_name})||'':'';}
function projection(id){if(id===4326||id===4674)return p=>p;let def;if(id===3857)def='EPSG:3857';else {const r=rows(sourceDb,'SELECT * FROM gpkg_spatial_ref_sys WHERE srs_id=?',[id])[0];if(!r||r.definition==='undefined')throw Error('CRS sem definição: '+id);def=r.definition;if(r.organization==='EPSG'&&r.organization_coordsys_id>=31977&&r.organization_coordsys_id<=31985)def=`+proj=utm +zone=${r.organization_coordsys_id-31960} +south +ellps=GRS80 +units=m +no_defs`;}const converter=proj4(def,'EPSG:4326');return p=>converter.forward(p);}
function close(){routeReferenceReady=false;if(sourceDb)sourceDb.close();if(indexDb)indexDb.close();sourceDb=null;indexDb=null;}
async function importFile(file){await engine();const path='/source-'+Date.now()+'-'+crypto.randomUUID()+'.gpkg',reader=file.stream().getReader(),anterior={path:currentPath,index:currentIndex,layers:currentLayers,mapping:currentMapping};let written=0,last=0;close();try{await pool.importDb(path,async()=>{const r=await reader.read();if(cancelled)throw Error('Importação cancelada');if(r.done)return undefined;written+=r.value.length;if(written-last>4*1024*1024){last=written;postMessage({action:'progress',message:`Copiando ${Math.round(written/1048576)} / ${Math.round(file.size/1048576)} MB`});}return r.value;});sourceDb=new pool.OpfsSAHPoolDb(path,'r');currentPath=path;inspect();}catch(e){try{pool.unlink(path);}catch{}currentPath=anterior.path;currentIndex=anterior.index;currentLayers=anterior.layers;currentMapping=anterior.mapping;try{if(currentPath)sourceDb=new pool.OpfsSAHPoolDb(currentPath,'r');if(currentIndex)indexDb=new pool.OpfsSAHPoolDb(currentIndex,'r');}catch{}throw e;}finally{reader.releaseLock();}}
let remoteSource=null;
async function fetchNetworkRemote(url,options){for(let attempt=0;;attempt++){const response=await fetch(url,{...options,signal:AbortSignal.timeout(90000)});if(response.status!==429||attempt>=3)return response;postMessage({action:'progress',message:'Diretório ocupado. Retomando o download automaticamente…'});await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));}}
async function importRemote(m){
 const base=new URL(m.apiBase||self.location.origin);if(base.origin!==self.location.origin)throw Error('Abra o endereço oficial do Campo para baixar a rede com sua sessão.');const remoteOptions={cache:'no-store',credentials:'same-origin',headers:m.adminSession?{Authorization:'Bearer '+m.adminSession}:{}};
 await engine();const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('.campo-network-download',{create:true}),name='network.tmp';let writable;
 try{const handle=await dir.getFileHandle(name,{create:true});writable=await handle.createWritable();let offset=0;
 while(offset<m.size){if(cancelled)throw Error('Download cancelado');const r=await fetchNetworkRemote((m.apiBase||'')+'/api/network/chunk?offset='+offset+'&revision='+encodeURIComponent(m.revision),remoteOptions);if(!r.ok){const e=await r.json();throw Error(e.error||'Bloco da rede indisponível');}const bytes=new Uint8Array(await r.arrayBuffer()),expected=Math.min(m.chunkSize,m.size-offset);if(bytes.length!==expected)throw Error('Tamanho do bloco não confere');await writable.write(bytes);offset+=bytes.length;postMessage({action:'progress',message:'Baixando rede: '+Math.round(offset/1048576)+' / '+Math.round(m.size/1048576)+' MB'});}
 await writable.close();writable=null;const file=await handle.getFile();if(file.size!==m.size)throw Error('Arquivo incompleto');const verify=await fetchNetworkRemote((m.apiBase||'')+'/api/network/manifest',remoteOptions),latest=await verify.json();if(!verify.ok||latest.revision!==m.revision)throw Error('A rede mudou durante o download. Tente novamente.');remoteSource={...m};delete remoteSource.apiBase;delete remoteSource.accessToken;delete remoteSource.adminSession;
 const sig=new Uint8Array(await file.slice(0,16).arrayBuffer());if(String.fromCharCode(...sig).startsWith('SQLite format 3'))await importFile(file);else if(sig[0]===80&&sig[1]===75){await zipDirectory(file);const i=zipEntries.findIndex(e=>/(^|\/)Rede_Campo\.gpkg$/i.test(e.name));if(i<0&&zipEntries.length!==1)throw Error('ZIP com mais de uma base. Use pacote com Rede_Campo.gpkg ou somente um GPKG.');await openZip(i<0?0:i);}else throw Error('A origem central precisa conter GPKG ou ZIP válido.');
 }finally{if(writable)await writable.abort().catch(()=>{});await dir.removeEntry(name).catch(()=>{});}
}
function inspect(){const layers=rows(sourceDb,'SELECT * FROM gpkg_geometry_columns');if(!layers.length)throw Error('Pacote sem camadas vetoriais. Camadas raster e projeto QGIS não são interpretados nesta versão.');for(const l of layers){l.columns=rows(sourceDb,'PRAGMA table_info('+q(l.table_name)+')').map(r=>r.name).filter(n=>n!==l.column_name);l.count=rows(sourceDb,'SELECT count(*) AS n FROM '+q(l.table_name))[0].n;l.profile=campoNetworkProfile(l); }postMessage({action:'inspect',layers,centralSource:remoteSource,path:currentPath,engine:'SQLite OPFS'});}
async function zipDirectory(file){const tailStart=Math.max(0,file.size-65557),tail=new Uint8Array(await file.slice(tailStart).arrayBuffer()),d=new DataView(tail.buffer);let end=-1;for(let i=tail.length-22;i>=0;i--)if(d.getUint32(i,true)===0x06054b50){end=i;break;}if(end<0)throw Error('ZIP sem diretório central');let offset=d.getUint32(end+16,true),size=d.getUint32(end+12,true);if(offset===0xffffffff||size===0xffffffff){const locator=end-20;if(locator<0||d.getUint32(locator,true)!==0x07064b50)throw Error('ZIP64 sem localizador');const pos=Number(d.getBigUint64(locator+8,true)),x=new DataView(await file.slice(pos,pos+56).arrayBuffer());offset=Number(x.getBigUint64(48,true));size=Number(x.getBigUint64(40,true));}if(!Number.isSafeInteger(offset+size)||offset+size>file.size)throw Error('Diretório ZIP inválido');const cd=new Uint8Array(await file.slice(offset,offset+size).arrayBuffer()),v=new DataView(cd.buffer),entries=[];let i=0;while(i+46<=cd.length&&v.getUint32(i,true)===0x02014b50){const flags=v.getUint16(i+8,true),method=v.getUint16(i+10,true),nl=v.getUint16(i+28,true),el=v.getUint16(i+30,true),cl=v.getUint16(i+32,true);let compressed=v.getUint32(i+20,true),uncompressed=v.getUint32(i+24,true),localOffset=v.getUint32(i+42,true);const name=new TextDecoder(flags&2048?'utf-8':'windows-1252').decode(cd.subarray(i+46,i+46+nl));let extra=i+46+nl,extraEnd=extra+el;while(extra+4<=extraEnd){const tag=v.getUint16(extra,true),len=v.getUint16(extra+2,true);if(tag===1){let p=extra+4;for(const key of ['uncompressed','compressed','localOffset']){if((key==='uncompressed'?uncompressed:key==='compressed'?compressed:localOffset)===0xffffffff){const value=Number(v.getBigUint64(p,true));p+=8;if(key==='uncompressed')uncompressed=value;else if(key==='compressed')compressed=value;else localOffset=value;}}}extra+=4+len;}if(/\.gpkg$/i.test(name))entries.push({name,flags,method,compressed,uncompressed,localOffset});i+=46+nl+el+cl;}if(!entries.length)throw Error('Este ZIP não contém arquivo .gpkg. Se for um projeto .qgz, selecione a base Rede_Campo.gpkg ou o pacote Rede_Campo_Integrada.zip');zipFile=file;zipEntries=entries;postMessage({action:'zip-list',entries:entries.map(({name,uncompressed},index)=>({index,name,size:uncompressed}))});}
async function openZip(index){const entry=zipEntries[index];if(!entry)throw Error('Escolha um GPKG do ZIP');if(entry.flags&1)throw Error('ZIP criptografado não suportado');if(![0,8].includes(entry.method))throw Error('ZIP deve usar Store ou Deflate');await engine();const header=new DataView(await zipFile.slice(entry.localOffset,entry.localOffset+30).arrayBuffer());if(header.getUint32(0,true)!==0x04034b50)throw Error('Entrada ZIP inválida');const start=entry.localOffset+30+header.getUint16(26,true)+header.getUint16(28,true);if(start+entry.compressed>zipFile.size)throw Error('ZIP truncado');let offset=0,produced=0,ended=false;const chunks=[];const inflater=entry.method===8?new fflate.Inflate(chunk=>{if(chunk.length){produced+=chunk.length;if(produced>entry.uncompressed)throw Error('Tamanho ZIP inválido');chunks.push(chunk);}}):null;
// Entrega blocos diretamente ao SQLite em disco. Não cria GPKG temporário completo.
const file={name:entry.name,size:entry.uncompressed,stream:()=>({getReader:()=>({releaseLock(){},async read(){while(!chunks.length&&!ended){if(cancelled)throw Error('Importação cancelada');if(offset<entry.compressed){const n=Math.min(16384,entry.compressed-offset),data=new Uint8Array(await zipFile.slice(start+offset,start+offset+n).arrayBuffer());offset+=data.length;if(inflater)inflater.push(data,false);else {produced+=data.length;chunks.push(data);}}else {ended=true;if(inflater)inflater.push(new Uint8Array(),true);if(produced!==entry.uncompressed)throw Error('Tamanho descompactado não confere');}}return chunks.length?{done:false,value:chunks.shift()}:{done:true};}})})};await importFile(file);}
function geometryBounds(g){const b=[Infinity,Infinity,-Infinity,-Infinity];function visit(c){if(typeof c[0]==='number'){b[0]=Math.min(b[0],c[0]);b[1]=Math.min(b[1],c[1]);b[2]=Math.max(b[2],c[0]);b[3]=Math.max(b[3],c[1]);}else c.forEach(visit);}function geom(x){if(x.type==='GeometryCollection')x.geometries.forEach(geom);else visit(x.coordinates);}geom(g);return b;}
async function configure(m){if(indexDb)indexDb.close();currentLayers=m.layers;currentMapping=m.mapping;currentIndex='/index-'+Date.now()+'.db';indexDb=new pool.OpfsSAHPoolDb(currentIndex,'c');indexDb.exec('CREATE VIRTUAL TABLE spatial USING rtree(id,minx,maxx,miny,maxy); CREATE TABLE refs(id INTEGER PRIMARY KEY,layer INTEGER,row_id INTEGER,feeder TEXT); CREATE INDEX feeder_idx ON refs(feeder);');const insertBounds=indexDb.prepare('INSERT INTO spatial VALUES(?,?,?,?,?)'),insertRef=indexDb.prepare('INSERT INTO refs VALUES(?,?,?,?)');let count=0,skipped=0,scanned=0;const warnings=[];try{indexDb.exec('BEGIN');for(let li=0;li<currentLayers.length;li++){const l=currentLayers[li],transform=projection(l.srs_id),stmt=sourceDb.prepare('SELECT rowid AS _campo_rid,* FROM '+q(l.table_name));try{while(stmt.step()){if(cancelled)throw Error('Indexação cancelada');const row=stmt.get({}),blob=row[l.column_name];scanned++;try{if(!blob)continue;const g=decodeGeometry(blob,transform);if(!g)continue;const b=geometryBounds(g);if(!b.every(Number.isFinite))continue;count++;insertBounds.bind([count,b[0],b[2],b[1],b[3]]).stepReset();insertRef.bind([count,li,row._campo_rid,packageFeeder(l,row,m.mapping)]).stepReset();}catch(e){skipped++;if(!warnings.includes(e.message))warnings.push(e.message);}if(scanned%1000===0){indexDb.exec('COMMIT; BEGIN');postMessage({action:'progress',message:`Indexando ${scanned.toLocaleString('pt-BR')} feições · ${skipped} ignoradas`});await new Promise(r=>setTimeout(r,0));}}}finally{stmt.finalize();}}indexDb.exec('COMMIT');}catch(e){try{indexDb.exec('ROLLBACK');}catch{}throw e;}finally{insertBounds.finalize();insertRef.finalize();}if(!count)throw Error('Nenhuma geometria válida. '+warnings.join('; '));const b=rows(indexDb,'SELECT min(minx) west,min(miny) south,max(maxx) east,max(maxy) north FROM spatial')[0],feeders=rows(indexDb,"SELECT DISTINCT feeder FROM refs WHERE feeder<>'' ORDER BY feeder").map(r=>r.feeder);postMessage({action:'configured',config:{path:currentPath,indexPath:currentIndex,layers:currentLayers,mapping:currentMapping,bounds:b,count,feeders,skipped,warnings,engine:'SQLite OPFS',centralSource:remoteSource}});}
function visibleLayerIndices(visibleLayers){
 return currentLayers.flatMap((layer,index)=>!Array.isArray(visibleLayers)||visibleLayers.includes(layer.table_name)?[index]:[]);
}
function layerClause(m){
 if(!Array.isArray(m.visibleLayers))return '';
 const ids=visibleLayerIndices(m.visibleLayers);
 return ids.length?' AND r.layer IN ('+ids.join(',')+')':' AND 0';
}
function focus(m){if(!indexDb)return;if(m.blocks?.length){const summary=blockSummary(m);let bounds=null;for(const item of summary)bounds=mergeBlockBounds(bounds,item.bounds);postMessage({action:'focus',requestId:m.requestId,bounds});return;}const selection=feederSelection(m,false),filter=selection.sql,bind=selection.bind;const b=rows(indexDb,'SELECT min(s.minx) west,min(s.miny) south,max(s.maxx) east,max(s.maxy) north FROM spatial s JOIN refs r ON r.id=s.id WHERE 1=1'+filter+layerClause(m),bind)[0];postMessage({action:'focus',requestId:m.requestId,bounds:b});}
function searchCondition(layer,search){
 const text=String(search?.text||'').trim().slice(0,120),terms=text.split(/\s+/).filter(Boolean).slice(0,8),allowed=layer.columns||rows(sourceDb,'PRAGMA table_info('+q(layer.table_name)+')').map(x=>x.name).filter(k=>k!==layer.column_name);
 const columns=search?.column?allowed.filter(k=>k===search.column):allowed;
 if(!terms.length||!columns.length)return {sql:' AND 0',bind:[]};
 const bind=[];const sql=terms.map(term=>'('+columns.map(k=>{bind.push('%'+term.replace(/[\\%_]/g,'\\$&')+'%');return 'CAST('+q(k)+" AS TEXT) LIKE ? ESCAPE '\\'";}).join(' OR ')+')').join(' AND ');
 return {sql:' AND '+sql,bind};
}
function rowFeature(layer,row,transform){const geometry=decodeGeometry(row[layer.column_name],transform);if(!geometry)return null;delete row[layer.column_name];const id=layer.table_name+':'+row._campo_rid;delete row._campo_rid;for(const k of Object.keys(row))if(row[k] instanceof Uint8Array)delete row[k];return {type:'Feature',id,geometry,properties:{...row,_layer:layer.table_name,_class:layer.classification}};}
function inspectionPole(m){
 const id=String(m.pole||'').trim();
 if(!id||id.length>100||!sourceDb||!indexDb)return null;
 const isPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<85;
 let point=isPoint(m.point)?m.point:null;
 if(!point){
  const points=[];
  for(const layer of currentLayers.filter(l=>l.classification==='POSTE')){
   const column=(layer.mapping||currentMapping)?.pole;
   if(!column)continue;
   const found=rows(sourceDb,'SELECT '+q(layer.column_name)+' AS geom FROM '+q(layer.table_name)+' WHERE '+q(column)+' = ? COLLATE NOCASE LIMIT 3',[id]);
   const transform=projection(layer.srs_id);
   for(const row of found){const g=decodeGeometry(row.geom,transform);if(g?.type==='Point'&&isPoint(g.coordinates))points.push(g.coordinates);}
  }
  if(points.length!==1)return null;
  point=points[0];
 }
 const [lon,lat]=point,y=111195,x=y*Math.cos(lat*Math.PI/180),limit=1.5;
 const bind=[lon+limit/x,lon-limit/x,lat+limit/y,lat-limit/y],links={};
 for(const [i,layer] of currentLayers.entries()){
  const network=layer.classification?.toLowerCase();
  if(!['mt','bt','at'].includes(network))continue;
  const hits=rows(indexDb,'SELECT r.row_id FROM spatial s CROSS JOIN refs r ON r.id=s.id WHERE s.minx<=? AND s.maxx>=? AND s.miny<=? AND s.maxy>=? AND r.layer=? LIMIT 161',[...bind,i]);
  if(!hits.length||hits.length>160)continue;
  const column=(layer.mapping||currentMapping)?.span;
  const result=rows(sourceDb,'SELECT '+q(layer.column_name)+' AS _pole_geom'+(column?','+q(column)+' AS _pole_span':'')+
   (m.details?',*':'')+' FROM '+q(layer.table_name)+' WHERE rowid IN ('+hits.map(r=>Number(r.row_id)).join(',')+')');
  const transform=projection(layer.srs_id),close=p=>Math.hypot((p[0]-lon)*x,(p[1]-lat)*y)<=limit;
  for(const row of result){
   const g=decodeGeometry(row._pole_geom,transform);
   const lines=g?.type==='LineString'?[g.coordinates]:g?.type==='MultiLineString'?g.coordinates:[];
   if(!lines.some(line=>line.length>1&&(close(line[0])||close(line.at(-1)))))continue;
   links[network]??=[];
   const id=String(row._pole_span??'').trim().slice(0,100);
   if(!id||links[network].length>=20||links[network].some(span=>(m.details?span.id:span)===id))continue;
   if(!m.details){links[network].push(id);continue;}
   const properties=new Map(Object.entries(row).map(([name,value])=>[routeColumnName(name),value]));
   const value=(...names)=>names.map(name=>properties.get(name)).find(v=>v!=null&&String(v).trim());
   const section=String(value('tipotrecho','trecho')||'').trim().replace(/^T\s*/i,'').replace(/\.0$/,'');
   links[network].push({id,feeder:packageFeeder(layer,row,currentMapping)||'',
    section:['1','2','3'].includes(section)?section:null,block:value('namebloco','chave','bloco')||'',
    locality:value('localidade','municipio','cidade')||'',zone:value('zona','urbanorural')||''});
  }
 }
 return links;
}
function inspectionSpan(m){
 const candidates=[];
 if(sourceDb&&typeof m.id==='string'&&m.id.length<=1000)for(const layer of currentLayers){
  const column=(layer.mapping||currentMapping)?.span;
  if(!column||!['MT','BT','AT','REDE'].includes(layer.classification))continue;
  const found=rows(sourceDb,'SELECT rowid AS _campo_rid,* FROM '+q(layer.table_name)+' WHERE TRIM(CAST('+q(column)+' AS TEXT)) = ? COLLATE NOCASE LIMIT 33',[m.id]);
  if(found.length===33)return [];
  const transform=projection(layer.srs_id);
  for(const row of found){
   const feature=rowFeature(layer,row,transform);
   if(['LineString','MultiLineString'].includes(feature?.geometry?.type)){
    candidates.push({geometry:feature.geometry,feeder:packageFeeder(layer,row,currentMapping)});
   }
  }
 }
 return candidates;
}
function searchNetwork(m){
 if(!sourceDb)return postMessage({action:m.action==='universal-search'?'universal-search-results':'search-results',requestId:m.requestId,features:[],more:false});
 const groups=[];
 for(const l of currentLayers){if(m.layer&&l.table_name!==m.layer)continue;const condition=combinedNetworkCondition(l,{...m,search:m}),transform=projection(l.srs_id);const found=rows(sourceDb,'SELECT rowid AS _campo_rid,* FROM '+q(l.table_name)+' WHERE 1=1'+condition.sql+' LIMIT 33',condition.bind).map(row=>rowFeature(l,row,transform)).filter(Boolean);groups.push(found);}
 const features=[];for(let i=0;i<33;i++)for(const group of groups)if(group[i]&&features.length<33)features.push(group[i]);
 postMessage({action:m.action==='universal-search'?'universal-search-results':'search-results',requestId:m.requestId,features:features.slice(0,32),more:features.length>32});
}
function queryFiltered(m,limit){
 const selection=feederSelection(m,!m.strictFeeders);
 const onlyLayer=m.search?.layer?currentLayers.findIndex(l=>l.table_name===m.search?.layer):-1,searchLayerClause=m.search?.layer?(onlyLayer>=0?' AND r.layer='+onlyLayer:' AND 0'):'';
 const refs=indexDb.prepare(viewportRefs+selection.sql+layerClause(m)+searchLayerClause).bind([...viewportBind(m.bounds),...selection.bind]),features=[];const pending=currentLayers.map(()=>[]),conditions=currentLayers.map(l=>combinedNetworkCondition(l,m)),transforms=currentLayers.map(l=>projection(l.srs_id));let count=0;
 const flush=()=>{for(let i=0;i<pending.length;i++){const ids=pending[i];if(!ids.length)continue;const l=currentLayers[i],condition=conditions[i];if(!m.search?.layer||m.search?.layer===l.table_name){const matches=rows(sourceDb,'SELECT rowid AS _campo_rid,* FROM '+q(l.table_name)+' WHERE rowid IN ('+ids.map(Number).join(',')+')'+condition.sql+' LIMIT '+(limit+1-features.length),condition.bind);for(const row of matches){const f=rowFeature(l,row,transforms[i]);if(f)features.push(f);}}pending[i]=[];}};
 try{while(refs.step()){const row=refs.get({});pending[row.layer].push(row.row_id);if(++count%500===0){flush();if(features.length>limit)break;}}if(features.length<=limit)flush();}finally{refs.finalize();}
 return {features:features.slice(0,limit),capped:features.length>limit};
}
const viewportRefs='SELECT r.layer,r.row_id FROM spatial s CROSS JOIN refs r ON r.id=s.id WHERE s.minx<=? AND s.maxx>=? AND s.miny<=? AND s.maxy>=?';
const viewportBind=bounds=>[bounds.east,bounds.west,bounds.north,bounds.south];

function readViewportFeatures(refs){
 const byLayer=new Map(),features=[];
 for(const ref of refs){
  if(!byLayer.has(ref.layer))byLayer.set(ref.layer,[]);
  byLayer.get(ref.layer).push(Number(ref.row_id));
 }
 for(const [index,ids]of [...byLayer].sort(([a],[b])=>a-b)){
  const layer=currentLayers[index],transform=projection(layer.srs_id);
  const stmt=sourceDb.prepare('SELECT rowid AS _campo_rid,* FROM '+q(layer.table_name)+' WHERE rowid IN ('+ids.join(',')+')');
  try{while(stmt.step()){
   const feature=rowFeature(layer,stmt.get({}),transform);
   if(feature)features.push(feature);
  }}finally{stmt.finalize();}
 }
 return features;
}
function viewportPoles(m,indices,limit,preview){
 if(!indices.length||!limit)return {features:[],capped:false};
 const b=m.bounds,x=(b.east+b.west)/2,y=(b.north+b.south)/2;
 const nearest=' ORDER BY ((s.minx-?)*(s.minx-?)+(s.miny-?)*(s.miny-?)),r.id';
 const refs=rows(indexDb,viewportRefs+' AND r.layer IN ('+indices.join(',')+')'+nearest+' LIMIT '+(limit+1),[...viewportBind(b),x,x,y,y]);
 const selected=refs.slice(0,limit);
 const first=preview?readViewportFeatures(selected.splice(0,32)):[];
 if(first.length)preview({type:'FeatureCollection',features:first});
 return {features:[...first,...readViewportFeatures(selected)],capped:refs.length>limit};
}
function queryUnfiltered(m,limit){
 const selection=feederSelection(m,!m.strictFeeders),bind=[...viewportBind(m.bounds),...selection.bind];
 const sql=viewportRefs+selection.sql+layerClause(m);
 let refs=rows(indexDb,sql+' LIMIT '+(limit+1),bind);
 const capped=refs.length>limit;
 if(capped){
  const active=visibleLayerIndices(m.visibleLayers);
  const quota=Math.floor(limit/Math.max(1,active.length));
  refs=active.flatMap(index=>rows(indexDb,sql+' AND r.layer=? LIMIT '+quota,[...bind,index]));
 }
 return {features:readViewportFeatures(refs),capped};
}
function viewportCollection(m,preview){
 const limit=Number.isInteger(m.limit)?Math.max(100,Math.min(4000,m.limit)):4000;
 const poleLimit=Number.isInteger(m.poleLimit)?Math.max(0,Math.min(m.poleLimit,Math.floor(limit/2))):0;
 const active=visibleLayerIndices(m.visibleLayers);
 const poleLayers=poleLimit?active.filter(index=>String(currentLayers[index].classification).toUpperCase()==='POSTE'):[];
 const poles=viewportPoles(m,poleLayers,poleLimit,preview);
 const network=poleLayers.length?{...m,visibleLayers:active.filter(index=>!poleLayers.includes(index)).map(index=>currentLayers[index].table_name)}:m;
 const remaining=limit-poles.features.length;
 const result=network.search?.text||network.blocks?.length?queryFiltered(network,remaining):queryUnfiltered(network,remaining);
 return {collection:{type:'FeatureCollection',features:[...poles.features,...result.features]},capped:poles.capped||result.capped};
}
function query(m){
 if(!indexDb)return;
 const preview=m.previewPoles&&!m.context?collection=>postMessage({action:'view-poles',requestId:m.requestId,collection}):null;
 const result=viewportCollection(m,preview);
 if(m.context)result.context=viewportCollection({...m,...m.context});
 postMessage({action:'view',requestId:m.requestId,...result});
}
let queue=Promise.resolve(),latestView=null;
onmessage=e=>{
 if(e.data.action==='cancel'){cancelled=true;return;}
 const m=e.data,viewport=m.action==='view'&&m.coalesce==='viewport';
 if(viewport)latestView=m;
 queue=queue.then(async()=>{
  if(viewport&&latestView!==m)return;
  try{cancelled=false;if(m.action==='import-remote')await importRemote(m.manifest);else if(m.action==='inspect-file'){remoteSource=null;await importFile(m.file);}else if(m.action==='zip-list'){remoteSource=null;await zipDirectory(m.file);}else if(m.action==='open-zip')await openZip(m.index);else if(m.action==='configure')await configure(m);else if(m.action==='view')query(m);else if(m.action==='focus')focus(m);else if(m.action==='inspection-pole'){let links=null;try{links=inspectionPole(m);}catch{}postMessage({action:'inspection-pole',requestId:m.requestId,links});}else if(m.action==='inspection-span'){let candidates=[];try{candidates=inspectionSpan(m);}catch{}postMessage({action:'inspection-span',requestId:m.requestId,candidates});}else if(m.action==='search'||m.action==='universal-search')searchNetwork(m);else if(m.action==='route-reference')postMessage({action:'route-reference',requestId:m.requestId,count:await loadRouteReference(m.file)});else if(m.action==='route-network'){let referenceError='';try{await loadRouteReference();}catch(e){referenceError=e.message;}postMessage({action:'route-network',requestId:m.requestId,referenceError,...routeNetwork(m)});}else if(m.action==='block-summary')postMessage({action:'block-summary',requestId:m.requestId,items:blockSummary(m)});else if(m.action==='pause')await pausePackage();else if(m.action==='restore'){await engine();close();currentPath=m.config.path;currentIndex=m.config.indexPath;currentLayers=m.config.layers;currentMapping=m.config.mapping;sourceDb=new pool.OpfsSAHPoolDb(currentPath,'r');indexDb=new pool.OpfsSAHPoolDb(currentIndex,'r');postMessage({action:'restored'});}else if(m.action==='prune'){for(const path of m.paths||[])if(path&&path!==currentPath&&path!==currentIndex)pool.unlink(path);}else if(m.action==='remove'){close();if(currentPath)pool.unlink(currentPath);if(currentIndex)pool.unlink(currentIndex);postMessage({action:'removed'});}}catch(e){const busy=e.code==='CAMPO_PACKAGE_BUSY'||/createSyncAccessHandle|Access Handles|another open.*Handle/i.test(e.message);postMessage({action:busy?'busy':m.action==='universal-search'?'universal-search-error':m.action==='search'?'search-error':m.action==='block-summary'?'block-error':['route-network','route-reference'].includes(m.action)?'route-network-error':'error',requestId:m.requestId,message:busy?packageBusyError().message:e.message});}});};

function feederSelection(m,includeUnassigned=true){const values=[...new Set((Array.isArray(m.feeders)?m.feeders:(m.feeder?[m.feeder]:[])).map(v=>String(v).trim()).filter(Boolean))];return values.length?{sql:' AND (r.feeder IN ('+values.map(()=>'?').join(',')+')'+(includeUnassigned?" OR r.feeder=''":'')+')',bind:values}:{sql:'',bind:[]};}

function nameBlockColumn(columns){return (columns||[]).find(k=>String(k).replace(/[\s_]/g,'').toLowerCase()==='namebloco');}
function blockCondition(layer,codes){if(!codes?.length)return {sql:'',bind:[]};const columns=layer.columns||rows(sourceDb,'PRAGMA table_info('+q(layer.table_name)+')').map(x=>x.name),column=nameBlockColumn(columns);if(!column)return {sql:' AND 0',bind:[]};const values=[...new Set(codes.map(v=>String(v).trim().toUpperCase()).filter(Boolean))];if(values.length>500)throw Error('Use até 500 blocos por filtro.');return {sql:' AND UPPER(TRIM(CAST('+q(column)+' AS TEXT))) IN ('+values.map(()=>'?').join(',')+')',bind:values};}
function combinedNetworkCondition(layer,m){const search=m.search?.text?searchCondition(layer,m.search):{sql:'',bind:[]},blocks=blockCondition(layer,m.blocks);return {sql:search.sql+blocks.sql,bind:[...search.bind,...blocks.bind]};}
function mergeBlockBounds(a,b){if(!b)return a;if(!a)return {...b};return {west:Math.min(a.west,b.west),east:Math.max(a.east,b.east),south:Math.min(a.south,b.south),north:Math.max(a.north,b.north)};}
function geometryBlockBounds(g){let bounds=null;const walk=c=>{if(!Array.isArray(c))return;if(typeof c[0]==='number'){if(Number.isFinite(c[0])&&Number.isFinite(c[1]))bounds=mergeBlockBounds(bounds,{west:c[0],east:c[0],south:c[1],north:c[1]});}else c.forEach(walk);};if(g?.type==='GeometryCollection')for(const child of g.geometries||[])bounds=mergeBlockBounds(bounds,geometryBlockBounds(child));else walk(g?.coordinates);return bounds;}
function blockSummary(m){const codes=[...new Set((m.blocks||[]).map(v=>String(v).trim().toUpperCase()).filter(Boolean))];if(codes.length>500)throw Error('Use até 500 blocos por filtro.');const items=codes.map(code=>({code,count:0,bounds:null})),byCode=new Map(items.map(item=>[item.code,item]));if(!sourceDb||!codes.length)return items;for(const layer of currentLayers){if(Array.isArray(m.visibleLayers)&&!m.visibleLayers.includes(layer.table_name))continue;if(m.search?.layer&&m.search.layer!==layer.table_name)continue;const columns=layer.columns||rows(sourceDb,'PRAGMA table_info('+q(layer.table_name)+')').map(x=>x.name),column=nameBlockColumn(columns);if(!column)continue;const condition=combinedNetworkCondition(layer,m),feeders=feederSelection(m).bind,field=(layer.mapping||currentMapping).feeder;let feederSql='',feederBind=[];if(feeders.length&&field&&columns.includes(field)){feederSql=' AND (TRIM(CAST('+q(field)+' AS TEXT)) IN ('+feeders.map(()=>'?').join(',')+') OR '+q(field)+" IS NULL OR TRIM(CAST("+q(field)+" AS TEXT))='')";feederBind=feeders;}const stmt=sourceDb.prepare('SELECT '+q(column)+' AS block_code,'+q(layer.column_name)+' AS block_geom FROM '+q(layer.table_name)+' WHERE 1=1'+condition.sql+feederSql).bind([...condition.bind,...feederBind]),transform=projection(layer.srs_id);try{while(stmt.step()){const row=stmt.get({}),item=byCode.get(String(row.block_code??'').trim().toUpperCase());if(!item)continue;const bounds=geometryBlockBounds(decodeGeometry(row.block_geom,transform));if(!bounds)continue;item.count++;item.bounds=mergeBlockBounds(item.bounds,bounds);}}finally{stmt.finalize();}}return items;}

// A busca do planejador percorre somente as camadas MT e independe do zoom atual.
const routeColumnName=value=>String(value).normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
function isRouteLayer(layer){
 if(layer.geometry_type_name&&!/LINESTRING/i.test(layer.geometry_type_name))return false;
 return layer.classification==='MT'||/vao(?:s)?(?:de)?(?:rede)?(?:mt|primaria)|rede(?:eletrica)?(?:mt|primaria)/.test(routeColumnName(layer.table_name));
}
function routeNetwork({blocks=[],feeders=[],sections=[],zone='',featureId='',bounds=null}){
 if(!sourceDb)throw Error('Abra ou baixe a base de rede para pesquisar vãos.');
 if(blocks.length>500||feeders.length>30||sections.length>3)throw Error('Reduza o filtro de rede.');
 const layers=currentLayers.filter(isRouteLayer);
 if(!layers.length)throw Error('A base instalada precisa de uma camada de vãos MT.');
 const features=[],found=new Set(),limit=10000;
 let total=0,missingColumns=false,extent=null;
 for(const layer of layers){
  const columns=layer.columns||rows(sourceDb,'PRAGMA table_info('+q(layer.table_name)+')').map(r=>r.name);
  const names=new Map(columns.map(c=>[routeColumnName(c),c]));
  const column=(...aliases)=>aliases.map(name=>names.get(name)).find(Boolean);
  const id=column('id','idvao','idvaomt','gisid','idtrecho','idsegmento','objectid')||(layer.mapping?.span&&columns.includes(layer.mapping.span)?layer.mapping.span:null);
  if(!id){missingColumns=true;continue;}
  const native=field=>field?'n.'+q(field):'NULL';
  const term=expr=>"NULLIF(UPPER(TRIM(CAST("+expr+" AS TEXT))), '')";
  const identifier=term(native(id));
  const join=routeReferenceReady;
  const normalizeSection=e=>`CASE WHEN ${e} IN ('1','1.0','T1','T 1') THEN '1' WHEN ${e} IN ('2','2.0','T2','T 2') THEN '2' WHEN ${e} IN ('3','3.0','T3','T 3') THEN '3' END`;
  const normalizeZone=e=>`CASE WHEN ${e} IN ('U','URBANA','URBANO') THEN 'URBANO' WHEN ${e} IN ('R','RURAL') THEN 'RURAL' END`;
  const attr=(field,ref,normalize=value=>value)=>{
   const value=normalize(term(native(field)));
   return join?`COALESCE(${value},NULLIF(r.${ref},''))`:value;
  };
  const feederField=(layer.mapping||currentMapping).feeder;
  const fields={block:nameBlockColumn(columns)||column('chave','bloco','codchave','numoperativo'),
   feeder:columns.includes(feederField)?feederField:column('alimentador','feeder','alimentadorsgd','codalimentador'),
   section:column('tipotrecho','trecho','trechotipo','segmentacao','classificacaotrecho'),
   zone:column('zona','urbanorural','tipolocalidade','classificacaourbanorural'),
   locality:column('localidade','cidade','municipio','nomemunicipio')};
  const expressions=Object.fromEntries(Object.entries(fields).map(([key,field])=>[key,attr(field,key,key==='section'?normalizeSection:key==='zone'?normalizeZone:undefined)]));
  const filters=[['block',blocks],['feeder',feeders],['section',sections],['zone',zone?[zone]:[]]];
  if(!featureId&&filters.some(([field,values])=>values.length&&!fields[field]&&!join)){missingColumns=true;continue;}
  const bind=[];
  let where='';
  if(featureId){
   const prefix=layer.table_name+':';
   if(!featureId.startsWith(prefix)||!/^\d+$/.test(featureId.slice(prefix.length)))continue;
   where=' AND n.rowid=?';bind.push(Number(featureId.slice(prefix.length)));
  }else for(const [field,values] of filters){
   if(!values.length)continue;
   where+=' AND '+expressions[field]+' IN ('+values.map(()=>'?').join(',')+')';bind.push(...values);
  }
  let from=' FROM '+q(layer.table_name)+' AS n'+(join?' LEFT JOIN campo_mt_ref r ON r.id='+identifier:'')+' WHERE 1=1'+where;
  if(bounds&&indexDb){
   const ids=rows(indexDb,'SELECT r.row_id FROM spatial s CROSS JOIN refs r ON r.id=s.id WHERE r.layer=? AND s.minx<=? AND s.maxx>=? AND s.miny<=? AND s.maxy>=?',[currentLayers.indexOf(layer),bounds.east,bounds.west,bounds.north,bounds.south]);
   if(!ids.length)continue;
   const rowIds=ids.map(({row_id})=>Number(row_id));
   from+=' AND n.rowid IN ('+rowIds.join(',')+')';
  }
  if(blocks.length){
   for(const row of rows(sourceDb,'SELECT '+expressions.block+' AS code, COUNT(*) AS count'+from+' GROUP BY 1',bind)){found.add(row.code);total+=row.count;}
  }else total+=rows(sourceDb,'SELECT COUNT(*) AS count'+from,bind)[0].count;
  const transform=projection(layer.srs_id);
  const extra=[identifier+' AS _route_id',...Object.entries(expressions).map(([field,expr])=>expr+' AS _route_'+field)];
  if(join)extra.push('r.metres AS _route_metres');
  const stmt=sourceDb.prepare('SELECT n.rowid AS _campo_rid,n.*,'+extra.join(',')+from+' ORDER BY n.rowid').bind(bind);
  try{
   while(stmt.step()){
    const feature=rowFeature({...layer,classification:'MT'},stmt.get({}),transform);
    if(!feature)continue;
    extent=mergeBlockBounds(extent,geometryBlockBounds(feature.geometry));
    if(features.length<limit)features.push(feature);
   }
  }finally{stmt.finalize();}
 }
 const controls=[['block',blocks],['feeder',feeders],['section',sections],['zone',zone?[zone]:[]]].filter(([,values])=>values.length);
 const reference=routeReferenceReady&&!featureId&&!bounds?rows(sourceDb,'SELECT COUNT(*) count,SUM(metres) metres,COUNT(CASE WHEN metres>0 THEN 1 END) measured FROM campo_mt_ref WHERE 1=1'+controls.map(([field,values])=>' AND '+field+' IN ('+values.map(()=>'?').join(',')+')').join(''),controls.flatMap(([,values])=>values))[0]:null;
 return {features,total,reference,extent,capped:total>limit,missing:blocks.filter(code=>!found.has(code)),missingColumns};
}
