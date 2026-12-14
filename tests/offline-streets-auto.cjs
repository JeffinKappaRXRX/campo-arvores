const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'../docs');
function fixture(loadAuto=false){
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{value:id==='basemap'?'xyz':id==='streetRadius'?'30':'',hidden:id==='googleMap',disabled:false,textContent:'',checked:true});return nodes.get(id)};
 const events={},timers=[],store=new Map(),changes=[],reads=[],map={getCenter:()=>({lat:-9.97,lng:-67.81}),getZoom:()=>15,invalidateSize(){},removeLayer(){},createPane(){},getPane:()=>({style:{}}),attributionControl:{addAttribution(){}},on(){}};
 get('basemap').onchange=async()=>changes.push(get('basemap').value);
 const ctx=vm.createContext({console,Date,Math,Map,Number,Array,Promise,Object,String,Error,Boolean,JSON,Blob,URLSearchParams,AbortController,Image:class{},$:get,window:{addEventListener:(name,fn)=>(events[name]??=[]).push(fn)},document:{hidden:false,getElementById:()=>null,addEventListener:(name,fn)=>(events[name]??=[]).push(fn)},navigator:{onLine:true},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout(){},setInterval:(fn,ms)=>{timers.push({fn,ms,interval:true});return timers.length},fetch:async()=>({ok:true,text:async()=> 'window.CAMPO_CONFIG={};'}),req:async(_s,_m,op)=>op({get:key=>{reads.push(key);return structuredClone(store.get(key))},put:(value,key)=>{store.set(key,structuredClone(value));return value},delete:key=>store.delete(key)}),storage:async()=>{},fieldMap:map,db:{},googleMap:null,origin:null,xyzLayer:null,networkImportBusy:false,centralNetworkBusy:false,packageConfig:{bounds:{south:-10,north:-9.9,west:-67.9,east:-67.7}},networkData:null,requestNetworkView(){},syncFullMapTools(){},esc:s=>s,DEFAULT_XYZ:'https://example.test/{z}/{x}/{y}',liveGPSPosition:()=>null});
 vm.runInContext(fs.readFileSync(path.join(root,'offline-streets.js'),'utf8'),ctx);
 if(loadAuto)vm.runInContext(fs.readFileSync(path.join(root,'offline-auto.js'),'utf8'),ctx);
 const run=source=>vm.runInContext(source,ctx);return {ctx,get,store,changes,events,timers,reads,map,run};
}
const feature=i=>({type:'Feature',id:'way/'+i,geometry:{type:'LineString',coordinates:[[-67.81,-9.97],[-67.8,-9.96]]},properties:{name:'Rua '+i,highway:'residential'}});
(async()=>{
 let f=fixture();let calls=[];f.ctx.part=async part=>{calls.push(part);if(calls.length===3)throw Object.assign(Error('ocupado'),{retryable:true});return {features:[feature(calls.length)]}};f.run('fetchStreetPartWithRetry=part;');const previous={radius:2,bounds:{south:-10,north:-9,west:-68,east:-67},collection:{features:[feature(99)]},savedAt:'old'};f.store.set('offlineStreets',previous);f.ctx.previous=previous;f.run('offlineStreets=previous;');
 const a=f.run('downloadStreetArea(false,{radius:30,center:{lat:-9.97,lng:-67.81}})'),b=f.run('downloadStreetArea(false)');assert.equal(a,b);let result=await a;assert(!result.ok&&result.retryable);assert.equal(f.store.get('streetDownloadJob').next,2);assert.deepEqual(f.store.get('offlineStreets'),previous);assert.equal(calls.length,3);
 f.ctx.part=async part=>{calls.push(part);return {features:[feature(calls.length)]}};result=await f.run('downloadStreetArea(true)');assert(result.ok);assert.equal(calls.length,10);assert.equal(f.store.get('offlineStreets').radius,30);assert(!f.store.has('streetDownloadJob'));
 f=fixture();let attempts=0,waits=[];f.ctx.single=async()=>{if(++attempts<3)throw Object.assign(Error('HTTP 429'),{status:429,retryable:true});return {features:[feature(1)]}};f.ctx.wait=async ms=>waits.push(ms);f.run('fetchStreetPart=single;streetWait=wait;');await f.run('fetchStreetPartWithRetry({},"parte 1/9")');assert.equal(attempts,3);assert.equal(waits.length,2);assert(waits[1]>=4000);
 f=fixture();f.ctx.navigator.locks={request:async(_name,opts,callback)=>{assert(opts.ifAvailable);return callback(null)}};result=await f.run('downloadStreetArea(false)');assert(result.busy);assert(!f.store.has('streetDownloadJob'));
 f=fixture();const bounds=f.run('streetBounds({lat:-9.97,lng:-67.81},30)'),parts=f.run('streetParts({lat:-9.97,lng:-67.81},30)');assert.equal(parts.length,9);f.ctx.job={bounds,parts,next:1,radius:30,center:{lat:-9.97,lng:-67.81},features:[feature(1)]};f.run('offlineStreets=streetPartial(job)');assert(f.run('offlineStreets.partial'));assert(f.run('streetCoverage()'));f.map.getCenter=()=>({lat:bounds.north-.001,lng:bounds.east-.001});assert(!f.run('streetCoverage()'));
 f=fixture(true);let downloads=[];f.ctx.download=async(...args)=>{downloads.push(args);return {ok:true}};f.run('downloadStreetArea=download;streetAutomationReady=true;streetsInitialized=true;');await f.run('prepareAutomaticStreets()');assert.equal(downloads.length,1);assert.equal(downloads[0][1].radius,5);
 f.ctx.packageConfig=null;f.ctx.previous=previous;f.run('offlineStreets=previous');await f.run('prepareAutomaticStreets()');assert.equal(downloads[1][1].radius,30);
 f.ctx.saved={...previous,radius:30,bounds:{south:-10.4,north:-9.5,west:-68.2,east:-67.4},savedAt:'new'};f.run('offlineStreets=saved');f.reads.length=0;await f.run('prepareAutomaticStreets()');assert.equal(downloads.length,2);assert.equal(f.reads.length,0);
 f.run('streetAutoEnabled=false');await f.run('prepareAutomaticStreets()');assert.equal(downloads.length,2);
 f.run('streetsInitialized=true;renderStreets=()=>{};streetConnectionOnline=true;');await f.run('setStreetConnection(false)');assert.equal(f.get('basemap').value,'streets');await f.run('setStreetConnection(true)');assert.equal(f.get('basemap').value,'xyz');
 f.ctx.navigator.onLine=false;await f.run('checkStreetConnectivity()');assert.equal(f.get('basemap').value,'streets');
 f.ctx.navigator.onLine=true;await f.run('checkStreetConnectivity()');assert.equal(f.get('basemap').value,'xyz');
 f.run('reportHybridTileFailure({immediate:true})');await f.run('streetModeQueue');assert.equal(f.get('basemap').value,'streets');
 assert.equal(f.ctx.navigator.onLine,true,'a tile outage is not an internet outage');
 f.run('probeHybridAccess=async()=>true');await f.run('checkStreetConnectivity()');assert.equal(f.get('basemap').value,'xyz');
 f.run("streetAutoEnabled=true;queueStreetPreparation('first',500);");
 const deadline=f.run('streetAutoDue');f.run("queueStreetPreparation('move',8000);");assert.equal(f.run('streetAutoDue'),deadline);
 assert.equal(f.get('lat').value,'');assert.equal(f.get('lon').value,'');
 console.log('PASS: one download per tab, cross-tab lock, HTTP 429 retry, checkpoints resume only missing parts, old area preserved, partial coverage truthful, first 5 km and expansion to 30 km, no repeat reads/download when ready, network transitions and hybrid outage fallback, tree coordinates untouched.');
})().catch(error=>{console.error(error);process.exitCode=1});
