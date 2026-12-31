const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
const {decodeGeometry}=require('../docs/gpkg-reader.js');

function database(){
 const db=new DatabaseSync(':memory:');
 return {
  db,
  exec({sql,bind}){return db.prepare(sql).all(...bind);},
  prepare(sql){
   const statement=db.prepare(sql);
   let bind=[],iterator,current;
   return {
    bind(values){bind=values;return this;},
    step(){iterator??=statement.iterate(...bind);current=iterator.next();return !current.done;},
    get(){return current.value;},
    finalize(){iterator?.return();}
   };
  }
 };
}

const index=database(),source=database();
index.db.exec('CREATE VIRTUAL TABLE spatial USING rtree(id,minx,maxx,miny,maxy); CREATE TABLE refs(id PRIMARY KEY,layer,row_id,feeder)');
source.db.exec('CREATE TABLE spans(geom, Id, Name_Bloco); CREATE TABLE poles(geom, Id)');
const insertBounds=index.db.prepare('INSERT INTO spatial VALUES(?,?,?,?,?)');
const insertRef=index.db.prepare('INSERT INTO refs VALUES(?,?,?,?)');
const insertSpan=source.db.prepare('INSERT INTO spans VALUES(?,?,?)');
const insertPole=source.db.prepare('INSERT INTO poles VALUES(?,?)');

function geometry(points){
 const header=Buffer.alloc(points.length===1?13:17);
 header.write('GP');header[3]=1;header.writeInt32LE(4326,4);header[8]=1;
 header.writeUInt32LE(points.length===1?1:2,9);
 if(points.length>1)header.writeUInt32LE(points.length,13);
 const coordinates=Buffer.alloc(points.length*16);
 points.forEach(([x,y],i)=>{coordinates.writeDoubleLE(x,i*16);coordinates.writeDoubleLE(y,i*16+8);});
 return Buffer.concat([header,coordinates]);
}
for(let i=1;i<=240;i++){
 insertSpan.run(geometry([[0,0],[.25,.25]]),'V'+i,i<=200?'B1':'B2');
 insertBounds.run(i,0,.25,0,.25);
 insertRef.run(i,0,i,i<=200?'F1':'F2');
}
for(let i=1;i<=60;i++){
 const x=i/60;
 insertPole.run(geometry([[x,.5]]),'P'+i);
 insertBounds.run(240+i,x,x,.5,.5);
 insertRef.run(240+i,1,i,'OUTRO');
}
const post=[],decodes=[];
const context=vm.createContext({index,source,decodeGeometry(...args){decodes.push(args[0]);return decodeGeometry(...args);},Uint8Array,importScripts(){},postMessage(message){post.push(message);}});
const script=fs.readFileSync(require('node:path').join(__dirname,'../docs/package-worker.js'),'utf8');
vm.runInContext(script,context);
vm.runInContext(`
 sourceDb=source;indexDb=index;
 currentLayers=[
  {table_name:'spans',column_name:'geom',srs_id:4326,classification:'MT',columns:['Id','Name_Bloco']},
  {table_name:'poles',column_name:'geom',srs_id:4326,classification:'POSTE',columns:['Id']}
 ];
`,context);
const view={bounds:{west:0,south:0,east:1,north:1},limit:120,poleLimit:60,feeders:['F1'],blocks:['B1'],visibleLayers:['spans','poles']};
function query(updates={}){
 context.input={...view,...updates};
 vm.runInContext('query(input)',context);
 return post.pop();
}
const filtered=query(),filteredDecodes=decodes.length;
assert.equal(filtered.collection.features.length,120);
assert.equal(filtered.collection.features.filter(feature=>feature.properties._class==='POSTE').length,60);
assert(filtered.collection.features.filter(feature=>feature.properties._class==='MT').every(feature=>feature.properties.Name_Bloco==='B1'));
assert(filtered.capped);
assert(query({blocks:[],poleLimit:2}).collection.features.some(feature=>feature.properties.Id==='P30'),'bounded query selects poles near the center');
assert(query({visibleLayers:['spans']}).collection.features.every(feature=>feature.properties._class==='MT'));
assert(query({poleLimit:0}).collection.features.every(feature=>feature.properties._class==='MT'));
decodes.length=0;
const full=query({previewPoles:true,requestId:10});
const preview=post.shift();
assert.equal(preview.action,'view-poles');
assert.equal(preview.requestId,10);
assert.equal(preview.collection.features.length,32);
assert(preview.collection.features.every(feature=>feature.properties._class==='POSTE'));
const ids=message=>Array.from(message.collection.features,feature=>feature.id);
assert.deepEqual(ids(preview),ids(full).slice(0,32),'the first poles are kept in the final result');
assert.deepEqual(ids(full).sort(),ids(filtered).sort(),'the view keeps the same features within the same budget');
assert.equal(decodes.length,filteredDecodes,'preview adds no geometry decodes to the complete query');
query({previewPoles:true,visibleLayers:['spans']});
assert.equal(post.length,0,'hidden poles are not loaded for preview');
const contextView=query({blocks:[],poleLimit:0,feeders:[],limit:400,
 context:{feeders:['F2'],strictFeeders:true}});
assert.equal(contextView.collection.features.length,300);
assert.equal(contextView.context.collection.features.length,40);
assert(contextView.context.collection.features.every(feature=>feature.properties.Name_Bloco==='B2'));

(async()=>{
 vm.runInContext('let unblock; queue=new Promise(resolve=>{unblock=resolve;})',context);
 context.messages=[
  {...view,action:'view',requestId:1,coalesce:'viewport'},
  {...view,action:'view',requestId:-1},
  {...view,action:'view',requestId:2,coalesce:'viewport',context:{feeders:['F2'],blocks:[],poleLimit:0}}
 ];
 vm.runInContext('for(const data of messages)onmessage({data});unblock();',context);
 await vm.runInContext('queue',context);
 assert.deepEqual(post.map(message=>message.requestId),[-1,2]);
 assert(post[1].context,'the latest request returns both layers even after an independent query');
index.db.close();
source.db.close();
console.log('PASS nearby poles, viewport filters and independent requests while the network reader is busy.');
})().catch(error=>{console.error(error);process.exitCode=1;});
