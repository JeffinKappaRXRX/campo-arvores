const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'docs/sw.js'),'utf8');
async function worker(keys){const events={},calls=[],cache={addAll:async requests=>{assert(requests.some(r=>r.url.endsWith('app-updates.js')));for(const request of requests){assert(fs.existsSync(path.resolve(root,'docs',request.url)),'Missing offline asset '+request.url);}calls.push('cached')}};const context=vm.createContext({self:{addEventListener:(name,fn)=>events[name]=fn,skipWaiting:async()=>calls.push('activate'),clients:{claim:async()=>calls.push('claim')}},caches:{open:async()=>cache,keys:async()=>keys,delete:async key=>calls.push('delete '+key)},Request:class{constructor(url){this.url=url}},URL,location:{origin:'https://example.test'},fetch:()=>{}});vm.runInContext(source,context);return {events,calls,async fire(name,extra={}){let work;events[name]({...extra,waitUntil:p=>work=p});await work;}};}
(async()=>{
 let w=await worker(['campo-app-old','offline-streets']);await w.fire('install');assert.deepEqual(w.calls,['cached']);await w.fire('message',{data:{type:'SKIP_WAITING'}});assert.deepEqual(w.calls,['cached','activate']);await w.fire('activate');assert(w.calls.includes('delete campo-app-old'));assert(!w.calls.includes('delete offline-streets'));assert(w.calls.includes('claim'));
 w=await worker(['campo-github-v4-2-2']);await w.fire('install');assert.deepEqual(w.calls,['cached','activate']);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'campo-release-test-'));try{fs.cpSync(path.join(root,'hosting'),path.join(dir,'hosting'),{recursive:true,filter:p=>!p.includes('/dist')});fs.mkdirSync(path.join(dir,'docs'));fs.writeFileSync(path.join(dir,'docs/sw.js'),source);fs.writeFileSync(path.join(dir,'docs/index.html'),'<html><script src="config.js"></script><script src="app.js"></script></html>');fs.writeFileSync(path.join(dir,'docs/app.js'),'one');const build=()=>{execFileSync(process.execPath,[path.join(dir,'hosting/build-release.mjs')]);return fs.readFileSync(path.join(dir,'docs/sw.js'),'utf8').match(/const CACHE='([^']+)'/)[1]};const first=build();assert.equal(build(),first);fs.writeFileSync(path.join(dir,'docs/app.js'),'two');assert.notEqual(build(),first);
 const output=fs.readFileSync(path.join(dir,'hosting/dist/_worker.js'));
 const release=(await import('data:text/javascript;base64,'+output.toString('base64'))).default;
 const page=await release.fetch(new Request('https://mapeamento-arvores.pages.dev/acesso'),{});
 assert.equal(page.status,200);
 const html=await page.text();
 assert(!html.includes('config.js'));
 const pinned=html.match(/src="(app[.]js[?]v=[0-9a-f]{20})"/)[1];
 const app=await release.fetch(new Request('https://mapeamento-arvores.pages.dev/'+pinned),{});
 assert.equal(await app.text(),'two','Recovery uses release assets under new request URLs');
 const desktopFile=path.join(dir,'docs/gestao-cadastro.js');
 fs.writeFileSync(desktopFile,'// Desktop controller');
 fs.writeFileSync(path.join(dir,'docs/index.html'),'<html class="account-locked"><head></head><body><script src="app.js"></script></body></html>');
 fs.writeFileSync(path.join(dir,'docs/gestao.html'),'<meta name="campo-management-build" content="old"><script src="gestao.js?v=12345678901234567890"></script>');
 fs.writeFileSync(path.join(dir,'docs/app.js'),"indexedDB.open('campo-vegetacao',1);\nwindow.addEventListener('DOMContentLoaded',()=>init().catch(console.error));");
 const version=build().replace('campo-app-','');
 const desktopOutput=fs.readFileSync(path.join(dir,'hosting/dist/_worker.js'));
 const desktopRelease=(await import('data:text/javascript;base64,'+desktopOutput.toString('base64'))).default;
 const get=route=>desktopRelease.fetch(new Request('https://mapeamento-arvores.pages.dev/'+route),{});
 const desktop=await get('gestao-cadastro.html');
 assert.equal(desktop.status,200);
 assert((await desktop.text()).includes('gestao-cadastro-app.js?v='+version));
 const desktopApp=await (await get('gestao-cadastro-app.js')).text();
 assert(desktopApp.includes("indexedDB.open('campo-gestao-cadastro',1)"));
 assert(!desktopApp.includes('()=>init()'));
 const management=await (await get('gestao.html')).text();
 assert(management.includes('gestao.js?v='+version));
 assert.equal((await (await get('gestao-release.json')).json()).build,version);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 console.log('PASS: cache-ready before activation, explicit activation, legacy bootstrap, unrelated caches preserved, deterministic build, changed asset generates new update.');
})().catch(e=>{console.error(e);process.exitCode=1});
