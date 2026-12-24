const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

const dom=new JSDOM('<div class="map-canvas"><div id="map"></div></div><input id="pole"><input id="lat"><p id="mapstatus"></p>',{
 url:'https://campo.test',runScripts:'outside-only'
});
const w=dom.window,$=selector=>w.document.querySelector(selector);
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.HTMLElement.prototype.scrollIntoView=()=>{};
w.confirm=()=>true;
w.sharedContext={};w.view=()=>{};w.scheduleDraft=()=>{};w.visibleSharedTrees=()=>[];
Object.defineProperty(w.navigator,'onLine',{value:false,configurable:true});
w.localStorage.setItem('campo-account-profile',JSON.stringify({id:'admin-performance'}));
w.CampoAccount={current:()=>({id:'admin-performance',role:'admin'})};

const points=Array.from({length:5000},(_,i)=>({post:String(1000000+i),lat:-9.97+(i%50)*.00001,lon:-67.81+Math.floor(i/50)*.00001,mo:1,routes:[]}));
w.localStorage.setItem('arbora.pruning.points.v1',JSON.stringify({points}));
w.localStorage.setItem('arbora.pruning.outbox.v1','[]');
let created=0,removed=0;
class CircleMarker{
 constructor(ll,options){created++;this.ll=ll;this.options={...options};this._radius=options.radius;}
 addTo(group){group.addLayer(this);return this;}
 setLatLng(ll){this.ll=ll;return this;}
 setRadius(radius){this._radius=radius;return this;}
 redraw(){return this;}
}
CircleMarker.extend=definition=>class extends CircleMarker{_updatePath(){return definition._updatePath.call(this);}};
const layer={items:new Set(),addTo(){return this;},addLayer(item){this.items.add(item);},removeLayer(item){removed++;this.items.delete(item);}};
w.L={
 DomEvent:{disableClickPropagation(){},disableScrollPropagation(){}},CircleMarker,
 canvas:()=>({}),layerGroup:()=>layer,polyline:()=>({addTo(){return this;},remove(){}})
};
w.CampoTreeMapIcon={path:()=>'',grouped:()=>false};
w.fieldMap={
 createPane:()=>({style:{}}),on(){},getZoom:()=>19,getBounds:()=>({pad(){return this;},getSouth:()=>-10,getNorth:()=>-9.9,getWest:()=>-68,getEast:()=>-67.7}),
 getCenter:()=>({lat:-9.97,lng:-67.81}),setView(){},
};
w.setInterval=()=>0;
w.eval(fs.readFileSync(new URL('../docs/map-viewport.js','file://'+__filename),'utf8'));
w.eval(fs.readFileSync(new URL('../docs/field-pruning-points.js','file://'+__filename),'utf8'));
w.CampoPruningPoints.start();

assert.equal(created,points.length,'a abertura desenha os potenciais uma vez');
const initialMarkers=created;
w.CampoPruningPoints.open(points[0]);
$('[data-answer="nao_existe"]').click();
assert.equal(created,initialMarkers,'dar baixa reaproveita os marcadores existentes');
assert.equal(removed,0,'dar baixa não apaga a camada para desenhá-la de novo');
assert.equal(layer.items.size,points.length,'os demais potenciais continuam visíveis');

dom.window.close();
console.log('PASS: baixa de potencial atualiza somente o ponto alterado, sem reconstruir 5.000 marcadores.');
