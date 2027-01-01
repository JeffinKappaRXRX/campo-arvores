const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 const source=fs.readFileSync('docs/shared-trees.js','utf8'),start=source.indexOf('async function sharedPull(){'),end=source.indexOf('\nasync function sharedJpeg',start);let calls=0,writes=0,paints=0,pages=[];
 const context=vm.createContext({Map,Promise,setTimeout,sharedPullPromise:null,sharedCacheDirty:false,sharedCursor:100,sharedTrees:new Map(Array.from({length:15000},(_,i)=>['t'+i,{id:'t'+i,sharedVersion:1}])),sharedCall:async()=>{calls++;await new Promise(r=>setImmediate(r));return pages.shift()||{changes:[],next:context.sharedCursor,hasMore:false};},cacheShared:async()=>{writes++;context.sharedCacheDirty=false;},refreshFeeders(){},repaintShared:()=>paints++});vm.runInContext(source.slice(start,end),context);
 await Promise.all([context.sharedPull(),context.sharedPull(),context.sharedPull()]);assert.equal(calls,1,'concurrent pollers share one request');assert.equal(writes,0,'unchanged poll must not rewrite 15,000 cached trees');assert.equal(paints,0,'unchanged poll must not recreate map pins');
 pages=[{changes:[{tree:{id:'t1',sharedVersion:2}}],next:101,hasMore:true},{changes:[{tree:{id:'new',sharedVersion:1}}],next:102,hasMore:false}];await context.sharedPull();assert.equal(writes,1,'multi-page changes commit cache once');assert.equal(paints,1);assert.equal(context.sharedTrees.get('t1').sharedVersion,2);assert.equal(context.sharedCursor,102);
 const geo=fs.readFileSync('docs/geo.js','utf8'),a=geo.indexOf('function inspectionPinIcon('),b=geo.indexOf('function ensurePackageWorker(',a);
 const frames=[],nodes={},hint={hidden:true,textContent:'',setAttribute(){}};
 let created=0,removed=0;
 const pinContext=vm.createContext({
  CampoMapViewport:require('../docs/map-viewport.js'),
  CampoTreeMapIcon:{grouped:()=>false,kind:()=>false,label:()=>'',svg:()=>'<svg/>'},
  CampoMapGuard:{begin(){},end(){}},FIELD_DETAIL_ZOOM:18,FIELD_POLE_ZOOM:16,FIELD_PIN_LIMIT:300,
  inspectionPinEntries:new Map(),inspectionPinGeneration:0,inspectionPinFrame:null,savedInspectionIcons:null,
  window:{},sharedReady:false,records:Array.from({length:15000},(_,i)=>({id:'tree'+i,lat:-9.9,lon:-67.8,species:'Tree'})),
  inspectionPins:null,selectedMapFeeders:()=>[],
  fieldMap:{getZoom:()=>12,project:([lat,lon])=>({x:lon*100,y:lat*100}),fitBounds(){},getBounds:()=>({pad(){return this;},getSouth:()=>-10,getNorth:()=>-9,getWest:()=>-68,getEast:()=>-67})},
  $:id=>nodes[id],document:{createElement:()=>hint,querySelector:()=>({append(node){nodes.inspectionPinStatus=node;}})},
  esc:String,requestAnimationFrame:fn=>{frames.push(fn);return frames.length;},cancelAnimationFrame(){},sharedPin(){},
  L:{divIcon:o=>o,layerGroup:()=>({addTo(){return this;},removeLayer(){removed++;}}),marker:()=>{created++;return {addTo(){return this;},bindTooltip(){},on(){},setTooltipContent(){},setLatLng(){},setIcon(){}};}}
 });
 vm.runInContext(geo.slice(a,b),pinContext);
 const began=performance.now();pinContext.renderInspectionPins();assert.equal(created,0,'pin creation yields before touching DOM');while(frames.length){const before=created;frames.shift()();assert(created-before<=50,'each frame has at most 50 new markers');}assert(created<=600);const count=created;assert(hint.hidden===false,'large overview explains grouping');assert.equal(vm.runInContext('[...inspectionPinEntries.values()].reduce((n,e)=>n+(e.record._cluster?.count||1),0)',pinContext),15000,'all points are represented, never truncated');pinContext.renderInspectionPins(false);assert.equal(created,count,'unchanged pins are reused');assert.equal(removed,0);console.log('PASS scale: 15,000 shared trees, deduplicated polling, zero cache writes/redraws without changes, one cache write for multiple pages; all points represented by up to 600 groups/markers with chunks of 50 ('+(performance.now()-began).toFixed(0)+' ms planner in synthetic Node test).');
})().catch(e=>{console.error(e);process.exitCode=1;});
