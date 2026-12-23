const assert=require('assert');
const K=require('../docs/controle-motoqueiros-core.js');
const p=K.plan({});
assert.equal(p.meta,1116);assert.equal(p.months.length,4);
assert.deepEqual(p.months.map(m=>m.key),['2027-02','2027-03','2027-04','2027-05']);
assert.deepEqual(p.months.map(m=>m.complement),[336,216,216,226]);
assert.equal(p.months[0].workdays,18); // fev/27: 20 dias úteis − carnaval (8 e 9)
const postId=v=>String(v??'').replace(/^226-/,'').replace(/^0+/,'');
const dayOf=v=>String(v).slice(0,10);
const points=[{post:'1',section:'1',feeder:'F',block:'A',municipality:'RIO BRANCO',state:'a_mapear',lat:1,lon:1},{post:'2',section:'3',feeder:'F',block:'A',municipality:'RIO BRANCO',state:'a_mapear',lat:1,lon:1}];
const m=K.measure({records:[{actor:'LUCIVALDO SILVA',pole:'226-1',createdAt:'2027-02-03T15:00:00Z'},{actor:'LUCIVALDO SILVA',pole:'226-1',createdAt:'2027-02-02T15:00:00Z'},{actor:'OUTRO',pole:'9',createdAt:'2027-02-02'},{actor:'Herlen',pole:'77',createdAt:'2027-01-20'}],
 answers:[{post:'8',answer:'nao_existe',confirmationMode:'admin_remote',actorName:'Herlen Souza',createdAt:'2027-02-04T12:00:00Z'},{post:'2',answer:'nao_existe',actorName:'Herlen Souza',createdAt:'2027-02-04T12:00:00Z'},{post:'3',answer:'existe',actorName:'Herlen',createdAt:'2027-02-04'}],
 points,actors:['LUCIVALDO SILVA','HERLEN SOUZA'],start:'2027-02-01',end:'2027-05-31',dayOf,postId});
assert.equal(m.length,2);assert.equal(m[0].day,'2027-02-02');assert.equal(m[0].kind,'t12');assert.equal(m[1].kind,'t3');assert.equal(m[1].actor,'HERLEN SOUZA');
// compensação: fevereiro fechado com 1000 → falta 116 repartida em 3 meses
const many=Array.from({length:1000},(_,i)=>({post:String(i),day:'2027-02-10',month:'2027-02',actor:'A',kind:'t12'}));
const c=K.control(p,many,'2027-03-10',['A','B']);
assert.equal(c.rows[0].status,'abaixo');assert.equal(c.rows[1].target,1116+Math.round(116/3));
assert.ok(c.rows[1].current&&c.rows[1].left>0);
const s=K.suggest(Array.from({length:60},(_,i)=>({post:String(i),lat:1,lon:1,section:i<30?'1':'3',feeder:'F',block:'B'+(i%3),municipality:'RIO BRANCO',state:'a_mapear'})),{actors:['A','B'],perDay:20,days:2,busy:new Set(['0'])});
assert.equal(s.candidates,59);assert.ok(s.routes.length>=2);assert.ok(s.routes.every(r=>r.feeder==='F'));
console.log('PASS controle motoqueiros: meta, medição, compensação e sugestão de despacho');
