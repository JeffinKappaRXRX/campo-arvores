const assert=require('assert');
const C=require('../docs/potencial-mo-core.js');
const rows=[
 ['226-100','AL-1','CH1','1','URBANO','executada',3,'2025-01-10',-9.9,-67.8,'OS1'],
 ['226-100','AL-1','CH1','1','URBANO','pendente',5,'2025-06-10',-9.9,-67.8,'OS2'],
 ['226-200','AL-1','CH1','1','URBANO','executada',2,'2025-02-10',-9.9,-67.8,'OS3'],
 ['226-300','AL-2','CH9','2','RURAL','executada',4,'2025-02-10',-10,-68,'OS4'],
 ['XYZ','AL-2','CH9','2','RURAL','executada',1,'2025-02-10',null,null,'OS5'],
];
const trees=new Map([['200',2]]);
const towns=C.blockMunicipalities([{feeder:'AL-1',block:'CH1',municipality:'RIO BRANCO',total:10},{feeder:'AL-2',block:'CH9',municipality:'XAPURI',total:5},{feeder:'AL-2',block:'CH9',municipality:'BRASILÉIA',total:2}]);
const pts=C.points(rows,trees,true,towns);
const by=Object.fromEntries(pts.map(p=>[p.id,p]));
assert.equal(by['226-100'].mo,5);assert.equal(by['226-100'].state,'a_mapear');assert.equal(by['226-100'].pending,true);
assert.equal(by['226-200'].state,'mapeado');assert.equal(by['226-300'].pole,'Brasiléia');assert.equal(by['226-300'].municipality,'XAPURI');
assert.equal(by['XYZ'].state,'sem_id');
assert.equal(C.points(rows,trees,false,towns).find(p=>p.id==='226-100').state,'verificar');
assert.equal(C.workdays('2027-02-01','2027-05-31',5),86);
assert.equal(C.months('2027-02-01','2027-05-31'),4);
assert.equal(C.money({motoqueiros:2,mensal:24000,start:'2027-02-01',end:'2027-05-31'}).total,192000);
const cov=C.plan(pts,1,'ponto');assert(cov.has('226-100')&&cov.size===1);
const s=C.sum(pts,cov);assert.equal(s.todo,2);assert.equal(s.todoMo,9);assert.equal(s.covered,1);assert.equal(s.left,1);assert.equal(s.mappedMo,2);
assert.equal(C.filter(pts,{poles:['Rio Branco']}).length,2);
assert.equal(C.filter(pts,{os:'pendente'}).length,1);
const r=C.rhythm([{actor:'Herlen',pole:'1',createdAt:'2026-12-01'},{actor:'Herlen',pole:'2',createdAt:'2026-12-01'},{actor:'Herlen',pole:'2',createdAt:'2026-12-02'},{actor:'Lucivaldo',pole:'5',createdAt:'2026-12-01'}],['herlen','LUCIVALDO']);
assert.equal(r.rows.find(x=>x.name==='Herlen').perDay,1.5);assert.equal(r.perDay,1.25);
const t=C.tree(pts,cov);assert.equal(t[0].name,'Rio Branco');assert.equal(t[0].children[0].children[0].name,'AL-1 / CH1');
console.log('PASS potencial MO: pontos, estados, polo, plano, custo e ritmo');
