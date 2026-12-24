const assert=require('node:assert/strict');
const {points,markers}=require('../docs/map-viewport.js');

const bounds=(south,west,north,east)=>({getSouth:()=>south,getWest:()=>west,getNorth:()=>north,getEast:()=>east});
const data=Array.from({length:20_000},(_,i)=>({id:i,lat:-10+Math.floor(i/200)/500,lon:-68+i%200/500}));
data.push({id:'empty',lat:'',lon:-68},{id:'invalid',lat:Infinity,lon:-68});
const query=points(data,{ordered:true});
for(const [s,w,n,e] of [[-10,-68,-9.99,-67.99],[-9.851,-67.708,-9.79,-67.61],[-90,-180,90,180],[-9.7,-67,-9.6,-66]]){
 const expected=data.slice(0,-2).filter(p=>p.lat>=s&&p.lat<=n&&p.lon>=w&&p.lon<=e);
 assert.deepEqual(query(bounds(s,w,n,e)),expected);
}

const scheduled=new Map(),drawn=new Set();
let serial=0,created=0;
global.requestAnimationFrame=fn=>{scheduled.set(++serial,fn);return serial;};
global.cancelAnimationFrame=id=>scheduled.delete(id);
const group={clearLayers(){drawn.clear();},removeLayer(marker){drawn.delete(marker);}};
const layer=markers(group,value=>{
 created++;
 return {value,addTo(){drawn.add(this);return this;}};
},{batch:2});
const view=list=>new Map(list.map(p=>[p.id,p]));
const frame=()=>{const [[id,fn]]=scheduled;scheduled.delete(id);fn();};

layer.update(view(data.slice(0,5)));
frame();
assert.equal(created,2);
layer.update(view(data.slice(1,4)));
frame();
assert.equal(created,4,'overlapping point is reused and the stale batch is cancelled');
assert.deepEqual([...drawn].map(marker=>marker.value.id),[1,2,3]);
layer.update(view(data.slice(1,4)));
assert.equal(scheduled.size,0);
layer.update(view(data.slice(4,9)));
layer.clear();
assert.equal(scheduled.size,0);
assert.equal(drawn.size,0);
console.log('PASS: viewport matches a full scan across 20,000 points and reuses overlapping markers.');
