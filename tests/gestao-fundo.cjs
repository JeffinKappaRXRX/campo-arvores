const assert=require('assert');
const timers=[];global.setTimeout=(fn,ms)=>{timers.push(fn);return timers.length;};global.clearTimeout=()=>{};global.queueMicrotask=fn=>fn();
const {controller}=require('../docs/gestao-fundo.js');
function fakeLayer(url){const h={};const l={url,on:(e,f)=>{(h[e]||=[]).push(f);return l;},emit:e=>(h[e]||[]).forEach(f=>f()),addTo(){return l;},remove(){l.removed=true;},setZIndex(){}};return l;}
const made=[];let msg='';
const c=controller({},{layer:(u)=>{const l=fakeLayer(u);made.push(l);return l;},choice:()=>'hybrid',online:()=>true,status:m=>{msg=m;}});
c.select(true);
// mapa escondido: nenhuma imagem pedida por vários prazos
for(let i=0;i<3;i++){const fn=timers.shift();fn&&fn();}
assert.equal(made.length,1,'não pode cair para a reserva sem falha real');
made[0].emit('tileload');const fn=timers.pop();fn&&fn();
assert.equal(msg,'','híbrido aceito');assert(!made[0].removed);
// falha real cai para o satélite
const c2=controller({},{layer:(u)=>{const l=fakeLayer(u);made.push(l);return l;},choice:()=>'hybrid',online:()=>true,status:m=>{msg=m;}});
timers.length=0;c2.select(true);const h=made.at(-1);h.emit('tileerror');h.emit('load');
assert(made.at(-1).url.includes('arcgisonline'),'falha real usa o satélite de reserva');
console.log('PASS fundo da gestão: espera o mapa aparecer e só usa reserva em falha real');
