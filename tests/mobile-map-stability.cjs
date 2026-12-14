const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const stability=require('../docs/field-map-stability.js');

assert.equal(stability.lowResource({userAgent:'Mozilla/5.0 (Linux; Android 15; moto g06)'}),true);
assert.equal(stability.lowResource({userAgentData:{mobile:true},deviceMemory:8,hardwareConcurrency:8}),true);
assert.equal(stability.lowResource({userAgent:'Desktop',deviceMemory:4,hardwareConcurrency:8}),true);
assert.equal(stability.lowResource({userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}),false);
assert.equal(stability.choose({manual:'0',navigatorLike:{userAgent:'Android'}}),true,'mobile safety overrides a manual heavy mode');
assert.equal(stability.choose({manual:'0',interrupted:true,navigatorLike:{userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}}),true);
assert.equal(stability.choose({manual:'1',navigatorLike:{userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}}),true);
assert.equal(stability.choose({manual:'0',navigatorLike:{userAgent:'Desktop',deviceMemory:8,hardwareConcurrency:8}}),false);

const root=path.join(__dirname,'..','docs');
const geo=fs.readFileSync(path.join(root,'geo.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
assert.match(geo,/preferCanvas:true,renderer:fieldRenderer/);
assert.match(geo,/fieldMapLight\?240:FIELD_NETWORK_LIMIT/);
assert.match(geo,/fieldMapLight\?45:FIELD_PIN_LIMIT/);
assert.match(geo,/control\.disabled=fieldMapSafetyRequired/);
assert.match(geo,/fieldMapLight=fieldMapSafetyRequired\|\|event\.target\.checked/);
assert(html.indexOf('field-map-stability.js')<html.indexOf('geo.js'));
assert(sw.includes("'./field-map-stability.js'"));
console.log('PASS mobile map stability: automatic safe mode, interrupted-load recovery, Canvas renderer and bounded map volume.');
