const CACHE='campo-app-0f29db5c387f60c0d85a';
const FILES=['./local-history.js','./tree-history.js','./tree-history.css','./draft-store.js','./password-visibility.js','./user-access.js','./user-access.css','./map-search-core.js','./map-search.js','./map-search.css','./admin-cleanup.js','./admin-cleanup.css','./admin-control.js','./admin-control.css','./team-presence.js','./street-view.js','./street-view.css','./map-hit-test.js','./clinometer-core.js','./field-measurements.js','./field-measurements.css','./offline-auto.js','./app-updates.js','./app-updates.css','./distance-units.js','./distance-fields.js','./distance-units.css','./map-ruler.js','./map-ruler.css','./tree-photos.js','./shared-trees.js','./campo-risco.js','./vera-campo.js','./tree-import.js','./shared.css','./tree-template.csv','./','./index.html','./style.css','./app.js','./geo.js','./package-access.js','./central-network.js','./measurement-quality.js','./network-search.js','./map-controls.js','./network-blocks.js','./gps-live.js','./field-reliability.js','./productivity.js','./inspection-rules.js','./inspection-completion.js','./api-client.js','./external-access.js','./network-profile.js','./network-format.js','./feeders-default.js','./plant.js','./sync.js','./google-drive.js','./exports.js','./field-workflow.js','./field-interface.js','./offline-streets.js','./google-drive-setup.gs.txt','./google-drive-update.gs.txt','./distance-ar.js','./auth-callback.html','./photo-export-worker.js','./vendor/msal-browser.min.js','./package-worker.js','./vendor/sqlite3.js','./vendor/sqlite3.wasm.gz.part1','./vendor/sqlite3.wasm.gz.part2','./vendor/fflate.js','./gpkg-reader.js','./privacy.html','./manifest.json','./icon.svg','./vendor/leaflet.js','./vendor/leaflet.css','./vendor/proj4.js'];
FILES.push('./route-core.js','./route-field.js','./field-pruning-points.js','./field-tap-chooser.js','./routes.css');
FILES.push('./tree-map-icon.js','./map-viewport.js');
FILES.push('./field-map-stability.js','./record-index.js');
FILES.push('./bt-feeder-lookup.js','./span-quality.js','./field-span-quality.js','./field-pole-check.js');
FILES.push('./field-photo-gps.js','./photo-exif-gps.js');
FILES.push('./especies-vera.js');
FILES.push('./registration-quality.js','./field-corrections.js','./registration-quality.css');
FILES.push('./pole-pruning.js','./atualizacao-cadastro.js');
FILES.push('./rua-arvore.js','./rua-arvore.css');
// Bootstrap installations from before the update manager: activate once, without navigating any client.
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));if((await caches.keys()).some(key=>key.startsWith('campo-github-')))await self.skipWaiting();})()));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&(key.startsWith('campo-app-')||key.startsWith('campo-github-'))).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(url.pathname==='/entrar'||url.pathname.startsWith('/api/')||url.pathname.endsWith('/config.js'))return;if(event.request.method!=='GET'||url.origin!==location.origin)return;event.respondWith(caches.open(CACHE).then(async cache=>{
 const cached=await cache.match(event.request);
 if(cached)return cached;
 if(url.searchParams.get('v')===CACHE.slice('campo-app-'.length)){
  const versioned=await cache.match(url.origin+url.pathname);
  if(versioned)return versioned;
 }
 try{return await fetch(event.request);}
 catch(error){
  if(event.request.mode==='navigate'&&url.searchParams.has('recuperar')&&url.pathname===new URL('./',self.registration.scope).pathname){
   const shell=await cache.match('./index.html');
   if(shell)return shell;
  }
  throw error;
 }
}));});

self.addEventListener('notificationclick',event=>{if(event.notification.tag!=='campo-access-requests')return;event.notification.close();event.waitUntil((async()=>{const url=new URL('/?admin=acessos',self.location.origin).href;const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const tab of tabs){if(new URL(tab.url).origin===self.location.origin){await tab.focus();tab.postMessage({type:'OPEN_ACCESS_REQUESTS'});return;}}await self.clients.openWindow(url);})());});
