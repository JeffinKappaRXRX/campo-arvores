const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('docs/gestao-map.js','utf8'),search=require('../docs/map-search-core.js');
const nodes={mapLabels:{value:'auto'},showTrees:{checked:true},mapCount:{textContent:''},
 desktopCollect:{checked:false},routeTreesOption:{hidden:true},showRouteTrees:{checked:false}},markers=[],shapes=[],layers=[],popups=[];let opened=null;
const map={getContainer:()=>({style:{}}),getZoom:()=>19,getSize:()=>({x:1800,y:1000}),getBounds:()=>({pad(){return this;},getWest:()=>-70,getSouth:()=>-11,getEast:()=>-60,getNorth:()=>-8}),latLngToContainerPoint:([lat,lon])=>({x:(lon+68)*10000,y:(lat+10)*10000}),removeLayer(){},fitBounds(){},setView(){}};
const obj=options=>({options,events:{},bindTooltip(text,opts){this.tooltip={text,opts};return this;},on(name,fn){this.events[name]=fn;return this;},addTo(group){group?.push?.(this);return this;},getBounds(){return {isValid:()=>true,getCenter:()=>({lat:-9.97,lng:-67.8})};}});
const L={divIcon:o=>o,marker:(ll,o)=>{const m=obj(o);m.ll=ll;markers.push(m);return m;},circleMarker:(ll,o)=>{const m=obj(o);m.ll=ll;shapes.push(m);return m;},DomEvent:{stopPropagation(){}},geoJSON:(fc,o)=>{const group=obj(o);layers.push(group);for(const f of fc.features||[fc]){const child=f.geometry.type==='Point'?o.pointToLayer(f,{lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]}):obj(typeof o.style==='function'?o.style(f):o.style);o.onEachFeature?.(f,child);}return group;},popup:()=>({setLatLng(){return this;},setContent(html){popups.push(html);return this;},openOn(){return this;}})};
const treeList=[];treeList.clearLayers=()=>{treeList.length=0;};
global.CampoSpanQuality=require('../docs/span-quality.js');
const ctx=vm.createContext({console,Map,Math,String,Number,JSON,URLSearchParams,AbortController,navigator:{onLine:true},document:{getElementById:id=>nodes[id]},$:id=>nodes[id],escape:s=>String(s??''),map,L,CampoMapSearch:search,config:{layers:[{table_name:'postes',profile:{style:{radius:7.56,weight:1.5,fillColor:'#fff'},labels:['Id','Annotation']}}]},visibleNetwork:[],routeDrawnFeatures:[],routePreviewFeatures:[],centralFeatures:[],outletPicker:null,CampoNetworkHit:require('../docs/map-hit-test.js'),network:{clearLayers(){}},selection:null,trees:treeList,treeSignature:'',lastTreeData:null,treeController:null,treeRequest:0,treeQuery:'',fitted:true,allowed:()=>true,window:{CampoControl:{mapParams:()=>new URLSearchParams(),openRecord:id=>{opened=id;}}},api:async path=>{assert(path.startsWith('/api/control/map?'),'trees must use the independent map endpoint');return {map:{count:1,points:[{id:'live-tree',lat:-9.97,lon:-67.8,species:'Oiti',pole:'123'}]},bounds:[-67.9,-10,-67.7,-9.9],total:15,available:15,filtered:false};}});
Object.assign(ctx,{cycleActive:false,routeTreeKey:'',routeTreeGroups:[],routeTreeMatcher:null,CampoRoutes:require('../docs/route-core.js')});
vm.runInContext(fs.readFileSync('docs/tree-map-icon.js','utf8'),ctx);
let treeBody;
const initialApi=ctx.api;
ctx.api=async(path,body)=>{treeBody=body;const data=await initialApi(path);data.map.points[0].grouped=grouped?'sim':'';return data;};
let grouped=false;
for(const [start,end]of [[' function hitNetwork(',' function setTiles('],[' function appendParams(',' function paint(data)'],[' function profile(',' async function search(']])vm.runInContext(source.slice(source.indexOf(start),source.indexOf(end)),ctx);
(async()=>{await ctx.refreshTrees(true);assert.equal(markers.length,1);assert.equal(markers[0].options.icon.className,'control-tree-pin');markers[0].events.click({originalEvent:{}});assert.equal(opened,'live-tree');assert.match(nodes.mapCount.textContent,/15 ativos/);
grouped=true;await ctx.refreshTrees(true);
assert.match(markers.at(-1).options.icon.className,/control-tree-group/);
assert.match(markers.at(-1).options.title,/Agrupamento de árvores/);
assert.deepEqual(markers.at(-1).ll,markers[0].ll);
ctx.routeTreeGroups=[{scopeId:'test-campaign',buffer:30,spans:[{id:'linked',feeder:'X',line:[[-67.8,-9.97],[-67.799,-9.97]]}]}];
ctx.syncRouteTreeFilter();assert.equal(nodes.routeTreesOption.hidden,true);
nodes.desktopCollect.checked=true;ctx.syncRouteTreeFilter();assert.equal(nodes.routeTreesOption.hidden,false);
assert.equal(treeBody,undefined);
nodes.showRouteTrees.checked=true;ctx.syncRouteTreeFilter();
assert.equal(JSON.stringify(treeBody),'{"routeIds":["test-campaign"]}');
assert(ctx.routeTreeMatcher({lat:-9.97,lon:-67.7995,feeder:'X'}));
assert(!ctx.routeTreeMatcher({lat:-9.97,lon:-67.7995,feeder:'Y'}));
nodes.desktopCollect.checked=false;ctx.syncRouteTreeFilter();
assert.equal(nodes.showRouteTrees.checked,false);assert.equal(treeBody,undefined);
const features=Array.from({length:500},(_,i)=>({type:'Feature',geometry:{type:'Point',coordinates:[-67.999+(i%30)*.004,-9.999+Math.floor(i/30)*.004]},properties:{_layer:'postes',Id:String(9000000+i),Annotation:'LONG DESCRIPTION THAT MUST NOT COVER THE MAP'}}));ctx.drawNetwork({type:'FeatureCollection',features});const normal=shapes.filter(s=>s.options.pane==='controlNetwork');assert(normal.every(s=>s.options.radius<4));const permanent=normal.filter(s=>s.tooltip?.opts.permanent);assert(permanent.length>0&&permanent.length<=60);assert(normal.every(s=>s.tooltip.text.length<=22));assert(normal.every(s=>s.tooltip.opts.className==='network-label'));
normal[0].events.click({latlng:{lat:-9.999,lng:-67.999}});assert(popups.at(-1).includes('LONG DESCRIPTION THAT MUST NOT COVER THE MAP'),'full attributes remain available on click');assert.equal(layers.at(-1).options.style.weight,3);assert(shapes.some(s=>s.options.pane==='controlSelection'&&s.options.radius===6));
const span={type:'Feature',geometry:{type:'LineString',coordinates:[[-67.997,-9.997],[-67.995,-9.995]]},properties:{Id:'V-42',_layer:'MT'}};
let received;
ctx.routeDrawnFeatures=[span];
ctx.outletPicker=(point,feature)=>{received={point,feature};return false;};
ctx.handleNetworkClick({latlng:{lat:-9.996,lng:-67.996}});
assert.equal(received.feature,span);
assert.equal(typeof ctx.outletPicker,'function','invalid outlet keeps the map in picking mode');
ctx.outletPicker=null;
ctx.handleNetworkClick({latlng:{lat:-9.996,lng:-67.996}});
assert(popups.at(-1).includes('V-42'),'route overlays expose span details without the network layer');
ctx.routeDrawnFeatures=[];ctx.centralFeatures=[span];
ctx.handleNetworkClick({latlng:{lat:-9.996,lng:-67.996}});
assert(popups.at(-1).includes('V-42'),'central MT remains clickable without a local GPKG');
ctx.centralFeatures=[{...span,id:'route-mt:54336589',properties:{Id:'54336589',_class:'MT',_layer:'Vãos MT',
 _route_feeder:'AAL-01C2',_route_section:'2',_route_block:'PAC5203',_route_poles:['54336330','54336336'],_route_locality:'PORTO ACRE',_route_zone:'URBANO'}}];
ctx.handleNetworkClick({latlng:{lat:-9.996,lng:-67.996}});
for(const label of ['54336589','AAL-01C2','T2','PAC5203','54336330','54336336','PORTO ACRE','URBANO'])
 assert(popups.at(-1).includes(label),'popup displays '+label);
ctx.routeDrawnFeatures=[span];
ctx.handleNetworkClick({latlng:{lat:-9.996,lng:-67.996}},{type:'Feature',geometry:{type:'Point',coordinates:[-67.996,-9.996]},properties:{Id:'54336330',_class:'POSTE',_layer:'Postes gerais'}});
assert(popups.at(-1).includes('ID do poste'),'a point opens its own popup over a route line');
const routeWorker=vm.createContext({importScripts(){},self:{},CampoRoutes:require('../docs/route-core.js')});
vm.runInContext(fs.readFileSync('docs/route-network-worker.js','utf8'),routeWorker);
routeWorker.networkFixture={feeders:['AAL-01C2','AAL-01C3'],localities:['PORTO ACRE'],blocks:['PAC5203','PAC22297'],
 ids:new Map([['54336589',0],['10',1]]),
 rows:[[54336589,0,0,1,2,0,0,'54336330','54336336',0,[-67000000,-9000000,-67000200,-9000000]],
  [10,1,0,1,3,1,20000,'54336330','9',0,[-67000000,-9000000,-67000200,-9000000]]]};
const detail=request=>JSON.parse(vm.runInContext('JSON.stringify(networkDetails(networkFixture,'+JSON.stringify(request)+'))',routeWorker));
assert.equal(detail({spanId:'54336589'}).estimated,true);
assert.equal(detail({spanId:'54336589'}).block,'PAC5203');
assert.deepEqual(detail({poleId:'226-054336330'}).spans.map(x=>[x.id,x.section,x.block]),[['54336589',2,'PAC5203'],['10',3,'PAC22297']]);
assert.equal(detail({poleId:'9999'}),null);
nodes.mapLabels.value='none';ctx.drawNetwork({type:'FeatureCollection',features:features.slice(0,1)});assert.equal(shapes.at(-1).tooltip,undefined);console.log('PASS control map: independent live-tree request, visible clickable tree icons, active/offscreen counts, compact symbols, collision-bounded short labels, full attributes on tap and reduced selection highlight.');})().catch(e=>{console.error(e);process.exitCode=1;});
