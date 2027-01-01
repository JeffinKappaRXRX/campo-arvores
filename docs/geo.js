'use strict';
const DEFAULT_SHAREPOINT='';
let networkImportBusy=false;
const btFeederReady=typeof document==='undefined'||typeof CampoBtFeeder!=='undefined'?Promise.resolve(typeof CampoBtFeeder==='undefined'?undefined:CampoBtFeeder.ready):new Promise(resolve=>{const script=document.createElement('script');script.src='bt-feeder-lookup.js';script.onload=()=>Promise.resolve(CampoBtFeeder.ready).then(resolve,resolve);script.onerror=()=>{console.warn('Relação BT → alimentador indisponível.');resolve();};document.head.append(script);});
function setNetworkImportBusy(value){networkImportBusy=value;if(typeof centralButtons==='function')centralButtons(typeof centralNetworkBusy!=='undefined'&&centralNetworkBusy);}
let fieldMap=null,treeMarker=null,gpsMarker=null,networkLayer=null,networkData=null,feederList=[],networkMapping={},googleMap=null,googleTree=null,googleGps=null,googleData=null,gpkgLayers=[],mapCentered=false,googleLoader=null;
const draftTreeIcons=[false,true].map(grouped=>L.divIcon({className:'tree-pin',html:CampoTreeMapIcon.svg(grouped),iconSize:[34,34],iconAnchor:[17,17]}));
$('grouped').addEventListener('change',updateMapPosition);
let networkPaintFrame=null,networkPaintGeneration=0,viewportTimer=null,fieldPolePreview=null,fieldViewportMoved=false;
const fieldDetailRenderers=new Map();
const FIELD_NETWORK_LIMIT=1000,FIELD_DETAIL_ZOOM=18,FIELD_POLE_ZOOM=16;
const DEFAULT_XYZ='https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';let xyzLayer=null,packageWorker=null,packageConfig=null,packageReady=false,querySerial=0,queryTimer=null,inspectionPins=null,layerVisibility={},focusSerial=0,mapFeederFilterValue="",mapFeederFilters=[];

const fieldMapModeKey='arbora.field.map.light.manual',fieldGpsMoveKey='arbora.field.gps.pending',fieldMapBootKey='arbora.field.map.booting';
function mapPreference(key,value){
 try{if(value===undefined)return localStorage.getItem(key);if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}catch{}
 return null;
}
const gpsMapInterrupted=Boolean(mapPreference(fieldGpsMoveKey));
const preferredMapMode=mapPreference(fieldMapModeKey);
const fieldMapBootInterrupted=Boolean(mapPreference(fieldMapBootKey));
const fieldStartupKey='arbora.field.startup.pending',fieldRecoveryKey='arbora.field.startup.recovery';
const recoveryRequest=new URLSearchParams(location.search).get('recuperar');
// Abertura interrompida NÃO prende mais o aparelho em recuperação: rede, árvores da equipe e sincronização
// abrem sempre (sem a rede não dá para cadastrar). A interrupção só liga o modo leve e, se foi na rede,
// abre a rede reduzida por 24 h. A recuperação manual continua por ?recuperar=1 e vale só para aquela abertura.
const recoveryPhase=mapPreference(fieldStartupKey);
const fieldRecovery=recoveryRequest==='1';
const fieldStartupInterrupted=Boolean(recoveryPhase);
mapPreference(fieldRecoveryKey,null);
if(recoveryRequest){
 const next=new URL(location.href);
 next.searchParams.delete('recuperar');
 history.replaceState(history.state,'',next);
}
if(recoveryPhase==='Rede do aparelho')window.CampoMapGuard?.mark?.('rede');
mapPreference(fieldStartupKey,null);
const fieldMapSafetyRequired=fieldRecovery||fieldStartupInterrupted||gpsMapInterrupted||fieldMapBootInterrupted||CampoMapStability.lowResource(navigator);
let fieldStartupPhase=null,fieldStartupQueue=Promise.resolve();
window.addEventListener('pagehide',()=>{
 if(fieldStartupPhase&&mapPreference(fieldStartupKey)===fieldStartupPhase)mapPreference(fieldStartupKey,null);
});

function runFieldMapStartup(label,load){
 fieldStartupQueue=fieldStartupQueue.then(async()=>{
  fieldStartupPhase=label;
  mapPreference(fieldStartupKey,label);
  try{await load();}
  catch(error){$('mapstatus').textContent=label+': '+error.message;console.warn(label,error);}
  finally{
   if(mapPreference(fieldStartupKey)===label)mapPreference(fieldStartupKey,null);
   fieldStartupPhase=null;
  }
 });
 return fieldStartupQueue;
}

let fieldMapLight=CampoMapStability.choose({manual:preferredMapMode,query:location.search,interrupted:fieldMapSafetyRequired,navigatorLike:navigator});
let gpsMapSettle;
mapPreference(fieldGpsMoveKey,null);
mapPreference(fieldMapBootKey,null);
function trackGpsMapMove(){
 clearTimeout(gpsMapSettle);
 mapPreference(fieldGpsMoveKey,'1');
 gpsMapSettle=setTimeout(()=>mapPreference(fieldGpsMoveKey,null),4000);
}
function fieldNetworkLimit(){
 // Perto do chão a área à vista é pequena: mostra toda a rede dela, até em celular fraco.
 // De longe (zoom baixo) segura o volume para o navegador do PWA não morrer.
 const reduced=window.CampoMapGuard?.reduced('rede'),zoom=fieldMap?fieldZoom():0;
 if(zoom>=FIELD_DETAIL_ZOOM-1)return reduced?1500:4000;
 if(zoom>=FIELD_POLE_ZOOM)return reduced?600:fieldMapLight?1200:2500;
 return reduced?120:fieldMapLight?240:FIELD_NETWORK_LIMIT;
}
function paintMapMode(){
 const control=$('fieldMapLightMode');
 control.checked=fieldMapLight;
 control.disabled=fieldMapSafetyRequired;
 control.title=fieldMapSafetyRequired?'Modo seguro automático neste aparelho':'Agrupa mais pontos para reduzir o trabalho do mapa';
}
$('fieldMapLightMode').onchange=async event=>{
 fieldMapLight=fieldMapSafetyRequired||event.target.checked;
 mapPreference(fieldMapModeKey,fieldMapLight?'1':'0');
 paintMapMode();
 if(!fieldMap)return;
 renderNetwork();renderInspectionPins();requestNetworkView();
};
function initGeo(){
 paintMapMode();
 $('basemap').value=navigator.onLine?'xyz':'local';
 const guard=window.CampoMapGuard;
 if(guard?.reducedList().length)gpsStatus('A última abertura foi interrompida. O mapa reduziu '+guard.names(guard.reducedList())+'.');
 const fieldRenderer=L.canvas({tolerance:fieldMapLight?5:8,padding:fieldMapLight?.08:.15});
 fieldMap=L.map('map',{preferCanvas:true,renderer:fieldRenderer,zoomAnimation:false,markerZoomAnimation:false,fadeAnimation:false}).setView([-9.975,-67.81],14);
 fieldMap.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
 L.control.scale({imperial:false}).addTo(fieldMap);
 fieldMap.on('click',e=>{
  if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick(e))return;
  if(typeof consumeMapRulerClick==='function'&&consumeMapRulerClick(e))return;
  if(consumeRouteFieldPoint(e.latlng)||selectNetworkAt(e.latlng))return;
  setTreeLocation(e.latlng.lat,e.latlng.lng);
 });
 fieldMap.on('movestart',()=>{
  fieldViewportMoved=true;clearFieldPolePreview();
  clearTimeout(viewportTimer);clearTimeout(queryTimer);querySerial++;
  if(networkPaintFrame!==null)cancelAnimationFrame(networkPaintFrame);
  networkPaintGeneration++;networkPaintFrame=null;
  if(inspectionPinFrame!==null)cancelAnimationFrame(inspectionPinFrame);
  inspectionPinGeneration++;inspectionPinFrame=null;
 });
 fieldMap.on('moveend resize',scheduleFieldViewport);
 window.addEventListener('campo-account-changed',()=>requestAnimationFrame(()=>{
  fieldMap.invalidateSize({pan:false});
  scheduleFieldViewport();
 }));
 $('mapstatus').textContent='Mapa local · toque para marcar a posição.';
 if($('basemap').value==='xyz'){try{applyXYZ();$('mapstatus').textContent='Google híbrido · abrindo a rede do aparelho…';}catch{$('basemap').value='local';}}
 window.CampoFieldRouteMap?.refresh();
 setTimeout(()=>window.CampoPruningPoints?.start(),0);
}

async function restoreFieldNetwork(){
 const [config,feeders,visibility,key]=await Promise.all(
  ['gpkgConfig','feeders','layerVisibility','googleKey'].map(name=>req('meta','readonly',store=>store.get(name)))
 );
 packageConfig=config;
 feederList=feeders||[];
 layerVisibility=visibility||{};
 $('googleKey').value=key||'';
 if(config){
  networkMapping=config.mapping||{};
  networkData={type:'FeatureCollection',features:[]};
  updateMapPosition();
  const opening=resumePackageAccess(config);
  renderLayerControls();
  await opening;return;
 }
 const [mapping,collection]=await Promise.all(
  ['networkMapping','network'].map(name=>req('meta','readonly',store=>store.get(name)))
 );
 networkMapping=mapping||{};
 networkData=collection;
 refreshFeeders();
 renderNetwork();
 updateMapPosition();
 if(networkData){if(!origin&&!$('lat').value)fitNetwork();return;}
 $('mapstatus').textContent='Mapa local · sem uma base de rede instalada.';
}

$('recoveryOpenNetwork')?.addEventListener('click',async event=>{
 const button=event.currentTarget;button.disabled=true;
 try{await runFieldMapStartup('Rede do aparelho',restoreFieldNetwork);}
 finally{button.disabled=false;}
});
$('recoveryOpenStreets')?.addEventListener('click',async event=>{
 const button=event.currentTarget;button.disabled=true;
 try{
  await runFieldMapStartup('Ruas salvas',async()=>{
   await initOfflineStreets();
   $('basemap').value='streets';
   await $('basemap').onchange({automatic:true});
  });
 }finally{button.disabled=false;}
});
function setTreeLocation(lat,lon){if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick({latlng:{lat,lng:lon}}))return;if(typeof mapRulerActive==='function'&&mapRulerActive())return;$('lat').value=lat.toFixed(7);$('lon').value=lon.toFixed(7);$('fullCoordinates').textContent=lat.toFixed(6)+', '+lon.toFixed(6);mapCentered=true;drawPin();scheduleDraft();}
function updateMapPosition(){if(!fieldMap)return;const has=$('lat').value!==''&&$('lon').value!=='',lat=Number($('lat').value),lon=Number($('lon').value),grouped=CampoTreeMapIcon.grouped({grouped:$('grouped').value}),icon=draftTreeIcons[Number(grouped)];if(has&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180){if(!treeMarker){treeMarker=L.marker([lat,lon],{icon,draggable:true}).addTo(fieldMap);treeMarker.on('click',e=>{if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick(e))return;if(typeof consumeMapRulerClick==='function'&&consumeMapRulerClick(e))return;const point=e.latlng||treeMarker.getLatLng();if(!consumeRouteFieldPoint(point))selectNetworkAt(point);});treeMarker.on('dragend',()=>{const p=treeMarker.getLatLng();setTreeLocation(p.lat,p.lng);});}else{treeMarker.setLatLng([lat,lon]);if(treeMarker.options.icon!==icon)treeMarker.setIcon(icon);}if(!mapCentered){/* só enquadra o alfinete recuperado do rascunho; nunca afasta o zoom de quem está trabalhando */const z=fieldMap.getZoom();if(z<17||!fieldMap.getBounds().contains([lat,lon]))fieldMap.setView([lat,lon],Math.max(z,fieldMapLight?17:18),{animate:false});mapCentered=true;}if(googleMap&&!$('googleMap').hidden){if(!googleTree){googleTree=new google.maps.Marker({map:googleMap,position:{lat,lng:lon},draggable:true});googleTree.addListener('click',e=>{if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick(e))return;if(typeof consumeMapRulerClick==='function'&&consumeMapRulerClick(e))return;if(!consumeRouteFieldPoint(e.latLng))selectNetworkAt(e.latLng);});googleTree.addListener('dragend',e=>setTreeLocation(e.latLng.lat(),e.latLng.lng()));}else googleTree.setPosition({lat,lng:lon});const title=grouped?'Agrupamento de árvores':'Árvore';if(googleTree.getTitle()!==title){googleTree.setTitle(title);googleTree.setIcon(grouped?{path:CampoTreeMapIcon.path(true),fillColor:'#11634f',fillOpacity:1,strokeColor:'#fff',strokeWeight:1.2,scale:1.3,anchor:new google.maps.Point(12,12)}:null);googleTree.setLabel(grouped?null:'Á');}}}
 else {if(treeMarker){fieldMap.removeLayer(treeMarker);treeMarker=null;}if(googleTree){googleTree.setMap(null);googleTree=null;}mapCentered=false;}
 const devicePosition=typeof liveGPSPosition==='function'?liveGPSPosition():origin;if(devicePosition){if(!gpsMarker)gpsMarker=L.circleMarker([devicePosition.lat,devicePosition.lon],{interactive:false,radius:6,color:'#fff',weight:2,fillColor:'#408cd0',fillOpacity:1}).addTo(fieldMap);else gpsMarker.setLatLng([devicePosition.lat,devicePosition.lon]);if(googleMap&&!$('googleMap').hidden){if(!googleGps)googleGps=new google.maps.Marker({map:googleMap,position:{lat:devicePosition.lat,lng:devicePosition.lon},label:'P',title:'Aparelho'});else googleGps.setPosition({lat:devicePosition.lat,lng:devicePosition.lon});}}
 else{if(gpsMarker){fieldMap.removeLayer(gpsMarker);gpsMarker=null;}if(googleGps){googleGps.setMap(null);googleGps=null;}}
}
$('centerGPS').onclick=()=>refreshGPS(false);
function featureLayerConfig(f){return packageConfig?.layers.find(l=>l.table_name===f.properties?._layer);}
function featureProfile(f){const l=featureLayerConfig(f);return l?.profile||(typeof campoNetworkProfile==='function'&&l?campoNetworkProfile(l):null);}
function featureValue(f,key){
 if(f.routeSpan)return {span:f.routeSpan.id,feeder:f.routeSpan.feeder}[key];
 const props=f.properties||{},layer=featureLayerConfig(f),prop=(layer?.mapping||networkMapping)[key],configured=prop?props[prop]:null;
 const classification=String(layer?.classification||props._class||'').toUpperCase();
 const isBt=(classification||String(props._layer||'').toUpperCase()).includes('BT');
 const usable=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&!(key==='feeder'&&isBt&&typeof CampoBtFeeder!=='undefined'&&!CampoBtFeeder.isFeeder(value));
 if(usable(configured))return configured;
 const isPoleId=key==='pole'&&fieldPole(f);
 if(isPoleId||key==='feeder'){
  const aliases=isPoleId?['idposte','iddoposte','poste','numoperativo','numerooperativo','id']:['alimentador','codigoalimentador','codalimentador','feeder'];
  const entries=Object.entries(props).map(([name,value])=>[name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]/g,'').toLowerCase(),value]);
  if(isPoleId){
   for(const alias of aliases){
    const match=entries.find(([name,value])=>name===alias&&usable(value));
    if(match)return match[1];
   }
  }else{
   const match=entries.find(([name,value])=>aliases.includes(name)&&usable(value));
   if(match)return match[1];
  }
 }
 return key==='feeder'&&typeof CampoBtFeeder!=='undefined'?CampoBtFeeder.lookup(props)||null:null;
}
function featureStyle(f){const p=featureProfile(f),s=p?{...p.style,...p.categories?.[String(f.properties?.[p.categoryField]??'NULL')]}:{color:color(f),weight:3,fillOpacity:.12};return {...s,radius:Math.max(2.5,Math.min(3.8,(s.radius||6)*.5)),weight:Math.max(1,Math.min(1.6,(s.weight||2.5)*.65))};}
function featureLabel(f){const p=featureProfile(f);return p?.labels.map(k=>String(f.properties?.[k]??'')).filter(Boolean).join(' · ')||'';}
function renderNetworkLabels(features){if(networkLabels)fieldMap.removeLayer(networkLabels);networkLabels=L.layerGroup().addTo(fieldMap);if(fieldMap.getZoom()<18)return;const occupied=new Set();let count=0;for(const f of features){const text=featureLabel(f).split(' · ')[0].slice(0,22);if(!text)continue;let c=f.geometry.coordinates;if(f.geometry.type==='MultiLineString')c=c[0];if(f.geometry.type==='LineString'||f.geometry.type==='MultiLineString')c=c[Math.floor(c.length/2)];if(!Array.isArray(c)||typeof c[0]!=='number')continue;const ll=L.latLng(c[1],c[0]),pt=fieldMap.latLngToContainerPoint(ll);const cell=Math.floor(pt.x/110)+':'+Math.floor(pt.y/28);if(occupied.has(cell)||!fieldMap.getBounds().contains(ll))continue;occupied.add(cell);const label=L.marker(ll,{interactive:true,bubblingMouseEvents:false,icon:L.divIcon({className:'network-label-anchor',html:'',iconSize:[0,0]})}).bindTooltip(esc(text),{permanent:true,interactive:true,direction:'right',className:'network-label',opacity:1}).addTo(networkLabels);const select=e=>{if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick(e))return;if(typeof consumeMapRulerClick==='function'&&consumeMapRulerClick(e))return;if(e.originalEvent)L.DomEvent.stopPropagation(e.originalEvent);if(consumeRouteFieldPoint(e.latlng||ll))return;showFeature(f);};label.on('click',select);label.getTooltip().on('click',select);if(++count>=(fieldMapLight?25:60))break;}}
let networkLabels=null;
function featureClass(f){const fixed=String(featureLayerConfig(f)?.classification||f.properties?._class||'').toUpperCase();if(['POSTE','EQUIPAMENTO'].includes(fixed))return fixed;if(!fixed&&f.geometry?.type==='Point'&&(/\bpostes?\b/i.test(String(f.properties?._layer||'').replace(/_/g,' '))||(!packageConfig&&networkMapping.pole&&f.properties?.[networkMapping.pole]!=null)))return 'POSTE';const values=[featureValue(f,'voltage'),fixed];for(const raw of values){const value=String(raw??'').toUpperCase();if(value.includes('BT'))return 'BT';if(value.includes('MT'))return 'MT';if(value.includes('AT'))return 'AT';if(value==='POSTE')return 'POSTE';}return 'REDE';}
function color(f){return {MT:'#287dd4',BT:'#29a85a',AT:'#c64f95',POSTE:'#555d63',REDE:'#886b42',EQUIPAMENTO:'#ffb54b'}[featureClass(f)];}
function networkLayerNames(){return packageConfig?packageConfig.layers.map(l=>l.table_name):[...new Set((networkData?.features||[]).map(f=>f.properties?._layer||'GeoJSON'))];}
function activeLayerNames(){return networkLayerNames().filter(name=>layerVisibility[name]!==false);}
function syncMapFeederFilter(all){const sel=$('mapFeederFilter'),value=mapFeederFilterValue;if(all){sel.innerHTML='<option value="">Todos os alimentadores</option>'+all.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');}if(value&&![...sel.options].some(o=>o.value===value)){const o=document.createElement('option');o.value=value;o.textContent=value;sel.append(o);}sel.value=value;if(typeof renderFeederChoices==='function')renderFeederChoices();}
$('mapFeederFilter').onchange=()=>{mapFeederFilterValue=$('mapFeederFilter').value;mapFeederFilters=[];syncMapFeederFilter();syncFullMapTools();renderNetwork();requestNetworkView();};
function renderLayerControls(){if(typeof updateNetworkSearchOptions==='function')updateNetworkSearchOptions();const names=networkLayerNames();$('mapLayerControls').hidden=!names.length;$('layerCount').textContent=names.length?'· '+activeLayerNames().length+'/'+names.length:'';const signature=JSON.stringify(names);if($('mapLayerList').dataset.signature!==signature){$('mapLayerList').dataset.signature=signature;$('mapLayerList').innerHTML=names.map((name,i)=>`<label class="layercheck"><input type="checkbox" data-visible-layer="${i}">${esc(name)}</label>`).join('');$('mapLayerList').querySelectorAll('input').forEach(input=>input.onchange=()=>{layerVisibility[names[Number(input.dataset.visibleLayer)]]=input.checked;persistLayerVisibility();});}$('mapLayerList').querySelectorAll('input').forEach(input=>input.checked=layerVisibility[names[Number(input.dataset.visibleLayer)]]!==false);}
async function persistLayerVisibility(){if(typeof requestBlockSummary==='function')requestBlockSummary();focusSerial++;querySerial++;renderNetwork();requestNetworkView();await req('meta','readwrite',s=>s.put(layerVisibility,'layerVisibility'));}
$('enableAllLayers').onclick=()=>{for(const name of networkLayerNames())layerVisibility[name]=true;persistLayerVisibility();};
$('disableAllLayers').onclick=()=>{for(const name of networkLayerNames())layerVisibility[name]=false;persistLayerVisibility();};
function visibleFeatures({poleReference=false}={}){
 if(!networkData)return [];
 const filters=selectedMapFeeders();
 return networkData.features.filter(feature=>{
  if(layerVisibility[feature.properties?._layer||'GeoJSON']===false)return false;
  if(poleReference&&fieldPole(feature))return true;
  if(typeof matchesNetworkSearch==='function'&&!matchesNetworkSearch(feature))return false;
  if(typeof matchesBlockFilter==='function'&&!matchesBlockFilter(feature))return false;
  if(!filters.length)return true;
  const feeder=featureValue(feature,'feeder');
  return feeder==null||feeder===''||filters.includes(String(feeder).trim());
 });
}
function scheduleFieldViewport(){
 if(document.hidden||$('inspect').hidden)return;
 clearTimeout(viewportTimer);
 viewportTimer=setTimeout(()=>{
  renderInspectionPins(false);
  if(!packageConfig&&networkData)renderNetwork();
 },120);
 if(packageConfig)requestNetworkView();
}
const fieldFeatureBounds=new WeakMap();
function visibleMapFeatures(){
 const features=visibleFeatures({poleReference:fieldPoleLimit()>0});
 if(fieldPolePreview?.requestId===querySerial){
  const {features:poles,ids}=fieldPolePreview;
  return [...poles,...features.filter(feature=>!ids.has(feature.id))];
 }
 if(packageConfig||features.length<=fieldNetworkLimit())return features;
 const bounds=fieldMap.getBounds().pad(.12);
 const viewport=[bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()];
 return features.filter(feature=>{
  if(!fieldFeatureBounds.has(feature))fieldFeatureBounds.set(feature,typeof CampoMapSearch!=='undefined'?CampoMapSearch.bounds(feature.geometry):null);
  const box=fieldFeatureBounds.get(feature);
  return !box||box.west<=viewport[2]&&box.east>=viewport[0]&&box.south<=viewport[3]&&box.north>=viewport[1];
 });
}
function fieldPole(feature){
 return ['Point','MultiPoint'].includes(feature.geometry?.type)&&featureClass(feature)==='POSTE';
}
function fieldZoom(){
 return $('basemap').value==='google'&&googleMap?googleMap.getZoom():fieldMap.getZoom();
}
function fieldPoleLimit(){
 const search=typeof activeNetworkSearch==='function'&&activeNetworkSearch();
 return fieldZoom()>=FIELD_POLE_ZOOM&&!search?Math.floor(fieldNetworkLimit()/2):0;
}
function cappedFieldFeatures(candidates){
 const limit=fieldNetworkLimit();
 if(candidates.length<=limit)return candidates;
 const poleLimit=fieldPoleLimit();
 const poles=poleLimit?candidates.filter(fieldPole).slice(0,poleLimit):[];
 const reserved=new Set(poles);
 return [...poles,...candidates.filter(feature=>!reserved.has(feature)).slice(0,limit-poles.length)];
}
function fieldMapFeatureStyle(feature,zoom){
 const cls=featureClass(feature),style=featureStyle(feature);
 if(cls==='POSTE'&&zoom>=FIELD_POLE_ZOOM)return {...style,radius:5.5,weight:1.7,color:'#15231d',fillColor:'#fff',fillOpacity:1};
 if(cls==='EQUIPAMENTO')return {...style,radius:zoom>=FIELD_DETAIL_ZOOM?6:5,weight:2,color:'#15231d',fillColor:'#ffb54b',fillOpacity:1};
 return style;
}
function consumeRouteFieldPoint(position){
 if(!position||$('inspect').hidden)return false;
 const lat=typeof position.lat==='function'?position.lat():position.lat,lng=typeof position.lng==='function'?position.lng():position.lng;
 return [lat,lng].every(Number.isFinite)&&Boolean(window.CampoFieldRouteMap?.consume([lng,lat]));
}
function fieldSelectionHandler(e,f){
 if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick(e))return;
 if(typeof consumeMapRulerClick==='function'&&consumeMapRulerClick(e))return;
 if(e.originalEvent)L.DomEvent.stopPropagation(e.originalEvent);
 if(consumeRouteFieldPoint(e.latlng||e.latLng))return;
 if(featureClass(f)!=='EQUIPAMENTO'&&!fieldPole(f)&&selectPoleAt(e.latlng||e.latLng))return;
 showFeature(f);
}
function newFieldNetworkLayer(zoom){
 if(zoom>=FIELD_POLE_ZOOM)for(const [name,z]of [['fieldDetailPoles',465],['fieldDetailSwitches',470]])if(!fieldMap.getPane(name)){
  fieldMap.createPane(name).style.zIndex=String(z);
  fieldDetailRenderers.set(name,L.canvas({pane:name,tolerance:4,padding:.08}));
 }
 return L.geoJSON(null,{
  style:feature=>fieldMapFeatureStyle(feature,zoom),
  pointToLayer:(feature,position)=>{
   const cls=featureClass(feature);
   const pane=cls==='POSTE'&&zoom>=FIELD_POLE_ZOOM?'fieldDetailPoles':cls==='EQUIPAMENTO'&&zoom>=FIELD_DETAIL_ZOOM?'fieldDetailSwitches':null;
   return L.circleMarker(position,pane?{pane,renderer:fieldDetailRenderers.get(pane)}:{});
  },
  onEachFeature:(f,element)=>{element.options.bubblingMouseEvents=false;element.on('click',e=>fieldSelectionHandler(e,f));}

 }).addTo(fieldMap);
}
function clearFieldPolePreview(){
 if(!fieldPolePreview)return;
 fieldPolePreview.layer.remove();
 fieldPolePreview=null;
}
function showFieldPolePreview(message){
 if(message.requestId!==querySerial||document.hidden||$('inspect').hidden||$('map').hidden)return;
 const zoom=fieldZoom();
 if(zoom<FIELD_POLE_ZOOM)return;
 clearFieldPolePreview();
 const features=message.collection.features,layer=newFieldNetworkLayer(zoom);
 fieldPolePreview={requestId:message.requestId,layer,features,ids:new Set(features.map(feature=>feature.id))};
 layer.addData(features);
}
function renderNetwork(requestId){
 if(!fieldMap)return;
 window.CampoMapGuard?.begin('rede');try{renderNetworkCore(requestId);}finally{window.CampoMapGuard?.end('rede');}
}
function renderNetworkCore(requestId){
 renderLayerControls();
 if(networkPaintFrame!==null)cancelAnimationFrame(networkPaintFrame);
 const generation=++networkPaintGeneration;
 if(networkLayer)fieldMap.removeLayer(networkLayer);
 const preview=fieldPolePreview&&fieldPolePreview.requestId===requestId?fieldPolePreview:null;
 if(preview)fieldPolePreview=null;else clearFieldPolePreview();
 const candidates=visibleMapFeatures(),features=cappedFieldFeatures(candidates),zoom=fieldZoom();
 const layer=preview?.layer||newFieldNetworkLayer(zoom);
 const toDraw=preview?features.filter(feature=>!preview.ids.has(feature.id)):features;
 networkLayer=layer;
 let index=0;
 const paint=()=>{
  if(generation!==networkPaintGeneration)return;
  const end=Math.min(index+(fieldMapLight?45:120),toDraw.length);
  layer.addData(toDraw.slice(index,end));index=end;
  networkPaintFrame=index<toDraw.length?requestAnimationFrame(paint):null;
 };
 if(toDraw.length)paint();else networkPaintFrame=null;
 if(networkLabels){networkLabels.remove();networkLabels=null;}
 if(zoom>=18)requestAnimationFrame(()=>{if(generation===networkPaintGeneration)renderNetworkLabels(features);});
 if(selectedNetworkFeature&&!features.some(f=>sameNetworkFeature(f,selectedNetworkFeature))){
  clearNetworkSelection();$('featureinfo').hidden=true;
 }
 $('mapstatus').textContent=networkData?features.length+' feições visíveis · '+(packageConfig?.count??networkData.features.length)+' na base local'+
  (candidates.length>features.length?' · aproxime para ver mais detalhes':''):'Rede ainda não importada. Importe GPKG ou GeoJSON em Configuração.';
 $('layerlegend').innerHTML=networkData?'<span>● MT</span><span style="color:#01ff51">● BT</span><span style="color:#c64f95">● AT</span><span>○ Postes</span><span style="color:#ffb54f">● Equipamentos</span>':'';
 if(mapFeederFilterValue)$('mapstatus').textContent+=' · '+mapFeederFilterValue;
 if(typeof activeBlockCodes==='function'&&activeBlockCodes().length)$('mapstatus').textContent+=' · '+activeBlockCodes().length+' blocos selecionados';
 if(zoom<FIELD_POLE_ZOOM&&packageConfig?.layers.some(layer=>layer.classification==='POSTE'&&layerVisibility[layer.table_name]!==false))$('mapstatus').textContent+=' · aproxime para selecionar postes';
 if(googleMap&&!$('googleMap').hidden)renderGoogleNetwork(features);
}
function applyNetworkBounds(x){if(!x||![x.south,x.west,x.north,x.east].every(Number.isFinite)){tell('Nenhuma feição encontrada para este alimentador nas camadas habilitadas.');return;}const b=L.latLngBounds([x.south,x.west],[x.north,x.east]);fieldMap.fitBounds(b,{padding:[20,20],maxZoom:18});if(googleMap)googleMap.fitBounds({north:x.north,south:x.south,east:x.east,west:x.west});}
function fitNetwork(){if(typeof activeBlockCodes==='function'&&activeBlockCodes().length&&!packageConfig){fitLocalBlockCodes();return;}if(packageConfig){if(!packageReady){if(typeof resumePackageAccess==='function'&&['blocked','paused'].includes(packageAccessState))resumePackageAccess();else tell('Aguarde a abertura da base.');return;}packageWorker.postMessage({action:'focus',search:typeof activeNetworkSearch==='function'?activeNetworkSearch():null,feeders:selectedMapFeeders(),blocks:typeof activeBlockCodes==='function'?activeBlockCodes():[],visibleLayers:activeLayerNames(),requestId:++focusSerial});}else if(networkData){
 const bounds=L.latLngBounds([]);
 for(const feature of visibleFeatures()){
  if(!fieldFeatureBounds.has(feature))fieldFeatureBounds.set(feature,typeof CampoMapSearch!=='undefined'?CampoMapSearch.bounds(feature.geometry):null);
  const box=fieldFeatureBounds.get(feature);
  if(box){bounds.extend([box.south,box.west]);bounds.extend([box.north,box.east]);}
 }
 if(!bounds.isValid()){tell('Sem feições visíveis para enquadrar.');return;}
 const b=bounds;applyNetworkBounds({south:b.getSouth(),west:b.getWest(),north:b.getNorth(),east:b.getEast()});}else tell('Sem feições visíveis para enquadrar.');}
$('fitNetwork').onclick=fitNetwork;
function closestFieldPole(visible,point,project){
 return fieldZoom()>=FIELD_POLE_ZOOM?CampoNetworkHit.closest(visible.filter(fieldPole),point,project,9):null;
}
function selectPoleAt(position){
 if(!position||typeof CampoNetworkHit==='undefined'||fieldZoom()<FIELD_POLE_ZOOM)return false;
 const lat=typeof position.lat==='function'?position.lat():position.lat,lng=typeof position.lng==='function'?position.lng():position.lng;
 if(![lat,lng].every(Number.isFinite))return false;
 const zoom=fieldZoom();
 const hit=closestFieldPole(cappedFieldFeatures(visibleMapFeatures()),[lng,lat],coordinate=>CampoNetworkHit.project(coordinate,zoom));
 if(!hit)return false;
 showFeature(hit);return true;
}
function fieldMapPixelDistance(latlng,line){
 const p=fieldMap.latLngToContainerPoint(latlng);let best=Infinity,prev=null;
 for(const [x,y] of line){const q=fieldMap.latLngToContainerPoint([y,x]);if(prev){const dx=q.x-prev.x,dy=q.y-prev.y,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p.x-prev.x)*dx+(p.y-prev.y)*dy)/den)):0;best=Math.min(best,Math.hypot(p.x-prev.x-t*dx,p.y-prev.y-t*dy));}prev=q;}
 return best;
}
function fieldTreeNear(latlng,radius){
 if(typeof inspectionPinEntries==='undefined')return null;
 const p=fieldMap.latLngToContainerPoint(latlng);let best=null,bestD=radius;
 for(const entry of inspectionPinEntries.values()){const r=entry.record,q=fieldMap.latLngToContainerPoint([Number(r.lat),Number(r.lon)]),d=Math.hypot(p.x-q.x,p.y-q.y);if(d<=bestD){best=r;bestD=d;}}
 return best;
}
function selectNetworkAt(position){
 if(!position||typeof CampoNetworkHit==='undefined')return false;
 const lat=typeof position.lat==='function'?position.lat():position.lat,lng=typeof position.lng==='function'?position.lng():position.lng;
 if(![lat,lng].every(Number.isFinite))return false;
 // Toque perto de uma árvore cadastrada abre a árvore (antes da rede e do vão da rota).
 if(fieldMap&&typeof fieldTreeNear==='function'){const tree=fieldTreeNear([lat,lng],14);if(tree){if(tree._cluster)fieldMap.fitBounds(tree._cluster.bounds,{padding:[35,35],maxZoom:Math.min(22,fieldMap.getZoom()+3)});else if(typeof sharedPin==='function')sharedPin(tree);return true;}}
 const point=[lng,lat],zoom=fieldZoom(),project=coordinate=>CampoNetworkHit.project(coordinate,zoom);
 const visible=cappedFieldFeatures(visibleMapFeatures());
 const hit=closestFieldPole(visible,point,project)||CampoNetworkHit.closest(visible,point,project);
 if(hit){showFeature(hit);return true;}
 const span=window.CampoFieldRouteMap?.span(point);
 if(!span)return false;
 // O vão da rota só responde ao toque em cima da linha (até 16 px); fora disso o toque segue o uso normal do mapa.
 if(fieldMap&&Array.isArray(span.line)&&span.line.length>1&&typeof fieldMapPixelDistance==='function'&&fieldMapPixelDistance([lat,lng],span.line)>16)return false;
 showRouteSpanFeature(span);
 return true;
}
function showRouteSpanFeature(span){
 showFeature({routeSpan:span,type:'Feature',id:span.id,geometry:{type:'LineString',coordinates:span.line},
  properties:{_class:'MT',_layer:'Rota de inspeção',ID:span.id,Alimentador:span.feeder,Chave:span.block,Trecho:span.section}});
}
function fieldSwitchCode(f){
 if(featureClass(f)!=='EQUIPAMENTO')return '';
 const attrs=Object.entries(f.properties||{}).map(([name,value])=>[name.toLowerCase().replace(/[\s_]/g,''),String(value??'').trim().toUpperCase()]);
 for(const name of ['name','numoperativo','numerooperativo','chave','nome']){
  const code=attrs.find(([key,value])=>key===name&&value)?.[1];if(code)return code;
 }
 return '';
}
function adjacentFieldPoint(f,cls){
 if(f.geometry?.type!=='Point'||typeof CampoRoutes==='undefined')return null;
 const matches=cappedFieldFeatures(visibleMapFeatures()).filter(candidate=>candidate!==f&&candidate.geometry?.type==='Point'&&
  featureClass(candidate)===cls&&CampoRoutes.distance(candidate.geometry.coordinates,f.geometry.coordinates)<=2);
 return matches.length===1?matches[0]:null;
}
function showFeature(f){
 if(typeof closeMapMenu==='function')closeMapMenu();highlightNetworkFeature(f);
 const feeder=featureValue(f,'feeder'),pole=featureValue(f,'pole'),span=featureValue(f,'span'),cls=featureClass(f),p=$('featureinfo');
 const present=v=>v!==null&&v!==undefined&&String(v).trim()!=='';
 const isPole=cls==='POSTE'&&present(pole),isSpan=['MT','BT','AT'].includes(cls)&&present(span);
 const switchCode=fieldSwitchCode(f),routeKey=switchCode&&window.CampoFieldRouteMap?.keyReady(switchCode);
 const adjacent=isPole?adjacentFieldPoint(f,'EQUIPAMENTO'):switchCode?adjacentFieldPoint(f,'POSTE'):null;
 // Chave em cima do poste: a confirmação da chave da rota fica disponível direto no painel do poste.
 const adjacentCode=isPole&&adjacent?fieldSwitchCode(adjacent):'',adjacentKey=adjacentCode&&window.CampoFieldRouteMap?.keyReady(adjacentCode);
 const title=isPole?'Poste · ID '+pole:isSpan?'Vão '+cls+' · ID '+span:switchCode?'Chave · '+switchCode:'Equipamento / referência';
 const details=Object.entries(f.properties||{}).filter(([k])=>!k.startsWith('_')).map(([k,v])=>`<tr><th scope="row">${esc(k)}</th><td>${esc(v??'—')}</td></tr>`).join('');
 p.hidden=false;p.innerHTML=`<div class="feature-head"><strong>${esc(title)}</strong><button type="button" id="closeFeature" class="secondary" aria-label="Fechar dados da rede">×</button></div><p>${esc(f.properties?._layer||'Rede')}${present(feeder)?' · '+esc(feeder):''}</p>${featureProfile(f)?.warning?`<p>${esc(featureProfile(f).warning)}</p>`:''}<details><summary>Ver todos os atributos</summary><table class="feature-attributes">${details}</table></details>${isPole||isSpan?`<p class="hint">${isSpan&&present(feeder)?'Ao confirmar, o alimentador do cadastro será substituído por '+esc(String(feeder).trim())+', conforme este vão.':'Confira a referência e confirme para preencher o cadastro.'}</p><button type="button" id="useFeature" class="primary">${isPole?'Confirmar ID do poste':present(feeder)?'Usar vão e alimentador':'Confirmar ID do vão'} ${esc(isPole?pole:span)}</button>`:routeKey?'<button type="button" id="inspectRouteSwitch" class="primary">Confirmar inspeção da chave</button>':switchCode?'':'<p class="hint">Sem ID de poste ou de vão associado nesta camada.</p>'}${adjacentKey?'<button type="button" class="primary" id="inspectAdjacentSwitch">Confirmar inspeção da chave '+esc(adjacentCode)+'</button>':''}${adjacent?'<button type="button" class="secondary" id="showAdjacentNetwork">'+(isPole?'Ver chave '+esc(adjacentCode||'')+' junto ao poste':'Ver poste junto à chave')+'</button>':''}`;
 const positionPanel=()=>{if($('mapWorkspace').classList.contains('map-expanded')){p.style.bottom='';return;}const map=$('map').hidden?$('googleMap'):$('map'),outer=$('mapWorkspace').getBoundingClientRect(),rect=map.getBoundingClientRect();p.style.bottom=Math.max(65,outer.bottom-rect.bottom+10)+'px';};positionPanel();
 $('closeFeature').onclick=()=>{p.hidden=true;clearNetworkSelection();};
 if(adjacent)$('showAdjacentNetwork').onclick=()=>showFeature(adjacent);
 if(adjacentKey)$('inspectAdjacentSwitch').onclick=()=>{$('closeFeature').click();window.CampoFieldRouteMap.openKey(adjacentCode);};
 if(routeKey)$('inspectRouteSwitch').onclick=()=>{$('closeFeature').click();window.CampoFieldRouteMap.openKey(switchCode);};
 if(isPole||isSpan)$('useFeature').onclick=()=>{if(isPole){
  $('pole').value=String(pole).trim();
  $('pole').dispatchEvent(new Event('input',{bubbles:true}));
  window.CampoFieldPoleCheck?.lookup(f.geometry?.coordinates);
 }if(isSpan){$('span').value=String(span);window.CampoFieldPoleCheck?.selectSpan(span,cls.toLowerCase());const network=$(cls.toLowerCase());network.checked=true;network.dispatchEvent(new Event('change',{bubbles:true}));if(present(feeder)){$('feeder').value=String(feeder).trim();$('feeder').dispatchEvent(new Event('input',{bubbles:true}));}if(typeof CampoFieldSpanQuality!=='undefined')CampoFieldSpanQuality.choose(f);}scheduleDraft();p.hidden=true;clearNetworkSelection();if(typeof renderCompletion==='function')renderCompletion();tell(isPole?'ID do poste confirmado no cadastro.':present(feeder)?'ID do vão confirmado · alimentador atualizado para '+String(feeder).trim()+'.':'ID do vão confirmado. Esta camada não informa alimentador; o valor anterior foi mantido.');};
}
function refreshFeeders(){const fromNetwork=networkData?networkData.features.map(f=>featureValue(f,'feeder')).filter(v=>v!==null&&v!==undefined&&v!=='').map(String):[];const all=[...new Set([...(typeof DEFAULT_FEEDERS!=='undefined'?DEFAULT_FEEDERS:[]),...feederList,...(typeof sharedReady!=='undefined'&&sharedReady?[...sharedTrees.values()].filter(r=>!r.sharedDeleted).map(r=>r.feeder).filter(Boolean):[]),...fromNetwork,...(packageConfig?.feeders||[])])].sort((a,b)=>a.localeCompare(b));$('feeders').innerHTML=all.map(v=>`<option value="${esc(v)}"></option>`).join('');syncMapFeederFilter(all);$('feederstatus').textContent=all.length?`${all.length} alimentadores · digite para pesquisar e selecionar`:'Importe uma lista ou rede com campo alimentador.';$('feederImportStatus').textContent=feederList.length?`${feederList.length} alimentadores adicionais importados.`:'113 alimentadores pré-cadastrados; códigos C, I e S preservados.';}
$('feeder').addEventListener('change',()=>{scheduleDraft();});
function parseFeederList(text){const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);const first=lines[0]||'';const sep=first.includes(';')?';':first.includes('\t')?'\t':',';const parse=line=>{const out=[];let value='',quoted=false;for(let i=0;i<line.length;i++){if(line[i]==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(line[i]===sep&&!quoted){out.push(value.trim());value='';}else value+=line[i];}out.push(value.trim());return out;};const header=parse(first);const idx=header.findIndex(v=>/^(alimentador|feeder|cod.*alimentador|nome.*alimentador)$/i.test(v));return [...new Set(lines.slice(idx>=0?1:0).map(l=>parse(l)[idx>=0?idx:0]).filter(Boolean))];}
$('feederFile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;feederList=parseFeederList(await file.text());if(!feederList.length)throw Error('Lista sem alimentadores');await req('meta','readwrite',s=>s.put(feederList,'feeders'));refreshFeeders();tell('Lista salva no dispositivo. Alimentador pode ser pesquisado no formulário.');}catch(err){tell(err.message);}e.target.value='';};
function automaticLayerMapping(l){const pick=re=>l.columns.find(c=>re.test(c))||'',cls=guessClass(l.table_name,l.geometry_type_name);return {feeder:pick(/alimentador|feeder/i),pole:pick(/num.operativo|id.poste|^poste$/i)||(cls==='POSTE'?pick(/^id$/i):''),span:pick(/id.vao|id.vão|^vao$|^vão$/i)||(['MT','BT','AT'].includes(cls)?pick(/^id$/i):''),voltage:pick(/tensao|tensão|voltage/i)};}
function mappingFields(columns){for(const [id,key,re]of [['feederField','feeder',/alimentador|feeder/i],['poleField','pole',/num.operativo|id.poste|poste/i],['spanField','span',/id.vao|id.vão|vao|vão/i],['voltageField','voltage',/classe|tipo.rede|nivel|tensao|tensão/i]]){const sel=$(id);sel.innerHTML='<option value="">Não associar</option>'+columns.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');const found=columns.find(c=>re.test(c));sel.value=found||'';}}
function guessClass(name,type){const upper=name.toUpperCase();if(/CHAVE|EQUIPAMENTO|ISOLACAO|ISOLAÇÃO/.test(upper))return 'EQUIPAMENTO';if(type.includes('POINT'))return 'POSTE';if(/(^|[^A-Z])BT([^A-Z]|$)/.test(upper))return 'BT';if(/(^|[^A-Z])AT([^A-Z]|$)/.test(upper))return 'AT';return 'MT';}

let pendingGeoJSON=null;
$('networkFile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(networkImportBusy||(typeof centralNetworkBusy!=='undefined'&&centralNetworkBusy)){e.target.value='';return;}setNetworkImportBusy(true);$('gpkgOptions').hidden=true;$('zipOptions').hidden=true;$('networkImportStatus').textContent='Preparando '+file.name+'…';pendingGeoJSON=null;const format=await detectNetworkFormat(file);if(format==='gpkg'||format==='zip'){setNetworkImportBusy(true);ensurePackageWorker();packageReady=false;packageWorker.postMessage({action:format==='zip'?'zip-list':'inspect-file',file});}else{pendingGeoJSON=JSON.parse((await file.text()).replace(/^\uFEFF/,''));validateGeoJSON(pendingGeoJSON);$('gpkgOptions').hidden=false;$('geojsonFields').hidden=false;$('layerChoices').innerHTML='<p>GeoJSON · '+pendingGeoJSON.features.length+' feições. Coordenadas em EPSG:4326 (longitude/latitude).</p>';mappingFields([...new Set(pendingGeoJSON.features.flatMap(f=>Object.keys(f.properties||{})))]);$('networkImportStatus').textContent='Confira as associações e importe.';setNetworkImportBusy(false);}}catch(err){setNetworkImportBusy(false);pendingGeoJSON=null;$('networkImportStatus').textContent='Não foi possível ler: '+err.message;}e.target.value='';};
function validateGeoJSON(fc){if(fc.type!=='FeatureCollection'||!Array.isArray(fc.features))throw Error('Use um GeoJSON FeatureCollection válido.');const valid=new Set(['Point','LineString','Polygon','MultiPoint','MultiLineString','MultiPolygon','GeometryCollection']);function coords(c){if(!Array.isArray(c))throw Error('Coordenadas inválidas');if(typeof c[0]==='number'){if(!Number.isFinite(c[0])||!Number.isFinite(c[1])||Math.abs(c[0])>180||Math.abs(c[1])>90)throw Error('GeoJSON precisa estar em longitude/latitude EPSG:4326');}else c.forEach(coords);}function geom(g){if(!g||!valid.has(g.type))throw Error('Geometria não suportada');if(g.type==='GeometryCollection')g.geometries.forEach(geom);else coords(g.coordinates);}for(const f of fc.features){if(f.type!=='Feature')throw Error('Feição inválida');geom(f.geometry);}}
$('importLayers').onclick=async()=>{try{$('importLayers').disabled=true;const newMapping={feeder:$('feederField').value,pole:$('poleField').value,span:$('spanField').value,voltage:$('voltageField').value};if(pendingGeoJSON){networkMapping=newMapping;}if(pendingGeoJSON){await saveNetwork(pendingGeoJSON);$('gpkgOptions').hidden=true;$('importLayers').disabled=false;pendingGeoJSON=null;}else{const selected=[...$('layerChoices').querySelectorAll('input:checked')].map(input=>{const i=Number(input.dataset.layer);return {...gpkgLayers[i],classification:$('layerChoices').querySelector(`[data-class="${i}"]`).value,mapping:Object.fromEntries(['feeder','pole','span','voltage'].map(k=>[k,$('layerChoices').querySelector(`[data-layer-field="${i}:${k}"]`).value]))};});if(!selected.length)throw Error('Selecione ao menos uma camada');$('networkImportStatus').textContent='Indexando base em disco…';setNetworkImportBusy(true);ensurePackageWorker();packageWorker.postMessage({action:'configure',layers:selected,mapping:newMapping});}}catch(err){setNetworkImportBusy(false);$('networkImportStatus').textContent=err.message;$('importLayers').disabled=false;}};
async function saveNetwork(fc){validateGeoJSON(fc);packageConfig=null;packageReady=false;await req('meta','readwrite',s=>s.delete('gpkgConfig'));await req('meta','readwrite',s=>s.put(fc,'network'));await req('meta','readwrite',s=>s.put(networkMapping,'networkMapping'));networkData=fc;if(typeof CampoFieldSpanQuality!=='undefined')CampoFieldSpanQuality.refresh();layerVisibility={};await req('meta','readwrite',s=>s.put(layerVisibility,'layerVisibility'));refreshFeeders();renderNetwork();fitNetwork();$('networkImportStatus').textContent=`${fc.features.length} feições salvas neste aparelho. Disponíveis offline.`;tell('Base da rede importada. Toque nas feições para consultar ou usar uma referência.');if(typeof queueStreetPreparation==='function')queueStreetPreparation('rede importada');}
$('removeNetwork').onclick=async()=>{if(!confirm('Remover a base da rede deste aparelho? Inspeções serão mantidas.'))return;await req('meta','readwrite',s=>s.delete('network'));if(packageWorker)packageWorker.postMessage({action:'remove'});packageConfig=null;packageReady=false;await req('meta','readwrite',s=>s.delete('gpkgConfig'));networkData=null;renderNetwork();refreshFeeders();$('networkImportStatus').textContent='Base removida.';};
$('saveGoogle').onclick=async()=>{await req('meta','readwrite',s=>s.put($('googleKey').value.trim(),'googleKey'));tell('Configuração Google salva neste navegador. Selecione Google híbrido no mapa com internet.');};
async function loadGoogle(){if(window.google?.maps?.Map)return;if(googleLoader)return googleLoader;const key=$('googleKey').value.trim();if(!key)throw Error('Informe a chave Maps JavaScript API em Configuração.');googleLoader=new Promise((res,rej)=>{const script=document.createElement('script');const timeout=setTimeout(()=>{googleLoader=null;rej(Error('Google não respondeu. Confira a conexão e a chave.'));},20000);window.campoGoogleReady=()=>{clearTimeout(timeout);res();};script.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(key)+'&callback=campoGoogleReady&v=weekly';script.async=true;script.onerror=()=>{clearTimeout(timeout);googleLoader=null;rej(Error('Não foi possível carregar o Google. Verifique internet e chave.'));};document.head.appendChild(script);});return googleLoader;}
$('basemap').onchange=async()=>{window.CampoMapGuard?.begin('fundo');try{return await basemapChange();}finally{window.CampoMapGuard?.end('fundo',5000);}};
async function basemapChange(){if($('basemap').value==='xyz'){if(!navigator.onLine){$('basemap').value='streets';return $('basemap').onchange({automatic:true});}try{applyXYZ();}catch(e){reportHybridTileFailure({immediate:true});return;}$('map').hidden=false;$('googleMap').hidden=true;fieldMap.invalidateSize();$('mapstatus').textContent='Google híbrido / XYZ online · rede local sobreposta';requestNetworkView();return;}if(xyzLayer){fieldMap.removeLayer(xyzLayer);xyzLayer=null;}if($('basemap').value==='local'){$('map').hidden=false;$('googleMap').hidden=true;fieldMap.invalidateSize();$('mapstatus').textContent=networkData?'Rede local · base disponível offline':'Rede local · importe sua base em Configuração';return;}try{if(!navigator.onLine)throw Error('Google híbrido requer internet. Use a rede local offline.');await loadGoogle();$('map').hidden=true;$('googleMap').hidden=false;if(!googleMap){const p=fieldMap.getCenter();googleMap=new google.maps.Map($('googleMap'),{center:{lat:p.lat,lng:p.lng},zoom:fieldMap.getZoom(),mapTypeId:'hybrid',streetViewControl:false,mapTypeControl:false,fullscreenControl:true});googleMap.addListener('click',e=>{if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick(e))return;if(typeof consumeMapRulerClick==='function'&&consumeMapRulerClick(e))return;if(consumeRouteFieldPoint(e.latLng)||selectNetworkAt(e.latLng))return;setTreeLocation(e.latLng.lat(),e.latLng.lng());});googleMap.addListener('idle',()=>{if(packageConfig)requestNetworkView();else renderGoogleNetwork();});}updateMapPosition();renderGoogleNetwork();$('mapstatus').textContent='Google híbrido · imagens online · rede importada sobreposta';}catch(err){tell(err.message);reportHybridTileFailure({immediate:true});}};
function renderGoogleNetwork(features=cappedFieldFeatures(visibleMapFeatures())){
 window.CampoFieldRouteMap?.refresh();
 if(googleData)googleData.setMap(null);
 googleData=new google.maps.Data({map:googleMap});googleData.addGeoJson({type:'FeatureCollection',features});
 const zoom=fieldZoom();
 googleData.setStyle(f=>{
  const props={};f.forEachProperty((v,k)=>props[k]=v);
  const type=f.getGeometry()?.getType(),feature={properties:props,geometry:{type}};
  const st=featureStyle(feature),cls=featureClass(feature),equipment=cls==='EQUIPAMENTO';
  const point=['Point','MultiPoint'].includes(type);
  const icon=point&&(equipment&&zoom>=FIELD_DETAIL_ZOOM||cls==='POSTE'&&zoom>=FIELD_POLE_ZOOM)?{path:equipment?'M -4,-4 4,-4 4,4 -4,4 Z':google.maps.SymbolPath.CIRCLE,
   scale:equipment?1.3:5.5,fillColor:equipment?'#ffb54b':'#fff',fillOpacity:1,strokeColor:'#15231d',strokeWeight:1.6}:undefined;
  return {strokeColor:st.color,strokeWeight:st.weight||3,fillColor:st.fillColor,fillOpacity:st.fillOpacity??.1,...(icon?{icon,zIndex:equipment?14:13}:{})};
 });
 googleData.addListener('click',e=>e.feature.toGeoJson(f=>fieldSelectionHandler(e,f)));
 if(selectedNetworkFeature)renderGoogleSelection();
 if(typeof mapRulerActive==='function'&&mapRulerActive())rulerSchedulePaint();
}
$('geoexport').onclick=()=>{const features=records.filter(r=>r.lat!==''&&r.lon!=='').map(r=>({type:'Feature',geometry:{type:'Point',coordinates:[Number(r.lon),Number(r.lat)]},properties:Object.fromEntries(Object.entries(r).filter(([k,v])=>!['photos','origin','heightMeasurement','plantIdentification'].includes(k)&&typeof v!=='object'))}));download(JSON.stringify({type:'FeatureCollection',features}),'application/geo+json','campo-inspecoes.geojson');tell('Pontos exportados em EPSG:4326. Fotos permanecem no backup JSON.');};
$('openSharepoint').onclick=()=>{const url=$('sharepoint').value||DEFAULT_SHAREPOINT;try{const parsed=new URL(url);if(parsed.protocol!=='https:')throw Error('Use endereço HTTPS');window.open(parsed.href,'_blank','noopener');}catch(err){tell('Destino inválido: '+err.message);}};
const helpSvg=(circ)=>`<svg viewBox="0 0 430 240" role="img" aria-label="Medição do tronco a 1,30 m"><path d="M0 207H430" stroke="#9bb18c" stroke-width="2"/><path d="M195 205Q211 180 204 50H252Q245 180 266 205" fill="#bc9d70" stroke="#826b49" stroke-width="2"/><path d="M204 50L158 12M251 50L281 9" stroke="#826b49" stroke-width="8"/><path d="M128 202V120M122 202H134M122 120H134" stroke="#164b3c" stroke-width="2"/><text x="60" y="163" fill="#164b3c" font-size="16">1,30 m</text>${circ?'<ellipse class="tape" cx="229" cy="120" rx="29" ry="10" stroke="#edbb3e" stroke-width="7" fill="none"/><text x="285" y="125" fill="#164b3c" font-size="15">Fita ao redor</text>':'<g class="caliper"><path d="M190 115H265M190 115V137M265 115V137" stroke="#164b3c" stroke-width="5"/><path d="M204 130H252" stroke="#edbb3e" stroke-width="4"/></g><text x="280" y="135" fill="#164b3c" font-size="15">Diâmetro direto</text>'}</svg>`;
for(const b of document.querySelectorAll('[data-help]'))b.onclick=e=>{e.preventDefault();const circ=b.dataset.help==='circ';$('helpTitle').textContent=circ?'CAP · circunferência a 1,30 m':'DAP · diâmetro a 1,30 m';$('helpVisual').innerHTML=helpSvg(circ);$('helpText').innerHTML=circ?'<p>Marque <strong>1,30 m do solo</strong>. Passe uma fita métrica comum ao redor do tronco, perpendicular ao eixo, sem folga. Informe o perímetro em centímetros no campo CAP.</p><p><strong>Exemplo: CAP 94,2 cm → DAP 30,0 cm.</strong> O aplicativo divide a circunferência por π. Uma fita diamétrica já indica o diâmetro: nesse caso use o campo DAP.</p>':'<p>Marque <strong>1,30 m do solo</strong>. Meça a largura do tronco diretamente com suta/paquímetro florestal. Informe o diâmetro em centímetros no campo DAP.</p><p><strong>Não use a volta do tronco como DAP.</strong> Se você medir com fita métrica comum ao redor, preencha CAP e deixe o aplicativo converter.</p>';$('helpText').innerHTML+='<p class="hint">Em terreno inclinado, use o lado mais alto do solo como referência. Bifurcações, deformações e vegetação agrupada exigem registrar o critério em Observação; deixe sem medida quando não houver tronco individual.</p>';$('dapHelp').showModal();};$('closeHelp').onclick=()=>$('dapHelp').close();

window.gm_authFailure=()=>{tell('Google recusou a chave. Exibindo o mapa de ruas disponível.');reportHybridTileFailure({immediate:true});};
// offline-auto.js owns connectivity changes; keep a single basemap coordinator.

let xyzSource=null;
function applyXYZ(){
 const url=$('xyzUrl').value.trim()||DEFAULT_XYZ;
 const parsed=new URL(url.replace(/\{[zxy]\}/g,'0'));
 if(parsed.protocol!=='https:'||!['{x}','{y}','{z}'].every(k=>url.includes(k)))throw Error('Use URL HTTPS com {z}, {x} e {y}.');
 if(xyzLayer&&xyzSource===url&&fieldMap.hasLayer(xyzLayer))return;
 if(xyzLayer)fieldMap.removeLayer(xyzLayer);
 const layer=L.tileLayer(url,{maxZoom:22,maxNativeZoom:20,keepBuffer:fieldMapLight?0:1,updateWhenIdle:true,updateWhenZooming:false,attribution:url.includes('google.')?'© <a href="https://maps.google.com" target="_blank">Google</a>':'Camada XYZ configurada'});
 let timeout;
 const selected=()=>xyzLayer===layer&&$('basemap').value==='xyz';
 layer.on('loading',()=>{
  clearTimeout(timeout);
  timeout=setTimeout(()=>{if(selected()&&!navigator.onLine)reportHybridTileFailure({immediate:true});},6500);
 });
 layer.on('tileload',()=>{
  if(!selected())return;
  clearTimeout(timeout);reportHybridTileSuccess();
 });
 layer.on('tileerror',()=>{if(selected())reportHybridTileFailure();});
 layer.on('remove',()=>clearTimeout(timeout));
 xyzLayer=layer;xyzSource=url;
 layer.addTo(fieldMap);
}
$('saveXYZ').onclick=async()=>{try{applyXYZ();await req('meta','readwrite',s=>s.put($('xyzUrl').value.trim()||DEFAULT_XYZ,'xyzUrl'));$('basemap').value='xyz';await $('basemap').onchange();tell('Camada XYZ aplicada.');}catch(e){tell(e.message);}};
function setMapFullscreen(full){if(!full)window.CampoFieldRouteMap?.closeTools();if(typeof stopStreetViewPicking==='function')stopStreetViewPicking();if(full&&typeof minimizeNetworkSearch==='function')minimizeNetworkSearch(false);clearNetworkSelection();if(typeof closeMapMenu==='function')closeMapMenu();$('featureinfo').hidden=true;$('featureinfo').style.bottom='';$('mapWorkspace').classList.toggle('map-expanded',full);document.body.classList.toggle('map-mode',full);$('expandMap').hidden=full;for(const id of ['map','googleMap'])$(id).style.position=full?'absolute':'relative';if(typeof syncFullMapTools==='function')syncFullMapTools();if(!full&&document.fullscreenElement===$('mapWorkspace'))document.exitFullscreen?.().catch(()=>{});setTimeout(()=>{fieldMap?.invalidateSize();if(googleMap)google.maps.event.trigger(googleMap,'resize');requestNetworkView();},50);}
$('expandMap').onclick=()=>{setMapFullscreen(true);$('mapWorkspace').requestFullscreen?.().catch(()=>{});};$('exitMap').onclick=()=>{if(typeof returnFromRuler==='function'&&returnFromRuler(false))return;setMapFullscreen(false);};$('confirmMap').onclick=()=>{if(!$('lat').value||!$('lon').value){$('fullCoordinates').textContent='Marque a árvore antes de confirmar';return;}setMapFullscreen(false);$('gpsinfo').scrollIntoView({block:'center',behavior:'smooth'});};$('markCenter').onclick=()=>{const p=$('basemap').value==='google'&&googleMap?googleMap.getCenter():fieldMap.getCenter();setTreeLocation(typeof p.lat==='function'?p.lat():p.lat,typeof p.lng==='function'?p.lng():p.lng);};document.addEventListener('keydown',e=>{if(e.key==='Escape')setMapFullscreen(false);});
let inspectionPinEntries=new Map(),inspectionPinFrame=null,inspectionPinGeneration=0,savedInspectionIcons=null;
const FIELD_PIN_LIMIT=180;
function inspectionPinIcon(r){return r._cluster?L.divIcon({className:'inspection-tree-cluster',html:'<span>'+r._cluster.count+'</span>',iconSize:[38,38],iconAnchor:[19,19]}):r.veraBase&&typeof veraPinIcon==='function'?veraPinIcon(r):savedInspectionIcons[String(CampoTreeMapIcon.kind(r))];}
function inspectionPinText(r){
 const name=r._cluster?r.species:CampoTreeMapIcon.label(CampoTreeMapIcon.kind(r))+(r.species||'Árvore registrada');
 return esc(name)+(r._cluster?'':' · '+esc(r.pole||r.externalId||'sem poste'));
}
let inspectionPinQuery=null;
function renderInspectionPins(refresh=true){
 if(refresh)inspectionPinQuery=null;
 if(!fieldMap)return;window.CampoMapGuard?.begin('pinos');try{renderInspectionPinsCore();}finally{window.CampoMapGuard?.end('pinos');}
}
function renderInspectionPinsCore(){
 if(!fieldMap)return;const generation=++inspectionPinGeneration;if(inspectionPinFrame!==null)cancelAnimationFrame(inspectionPinFrame);
 // Árvores da equipe: de perto mostra todas uma a uma (evita cadastro em duplicidade); de longe agrupa.
 const pinZoom=fieldMap.getZoom(),pinReduced=window.CampoMapGuard?.reduced('pinos'),pinLight=typeof fieldMapLight!=='undefined'&&fieldMapLight;
 const pinLimit=pinZoom>=FIELD_DETAIL_ZOOM-1?(pinReduced?400:1500):pinZoom>=FIELD_POLE_ZOOM?(pinReduced?150:pinLight?300:600):pinReduced?15:pinLight?45:FIELD_PIN_LIMIT;
 if(!inspectionPins)inspectionPins=L.layerGroup().addTo(fieldMap);
 if(!savedInspectionIcons)savedInspectionIcons=Object.fromEntries([false,true,'faixa'].map(kind=>[String(kind),L.divIcon({className:'saved-tree-pin'+(kind==='faixa'?' faixa-pin':''),html:CampoTreeMapIcon.svg(kind),iconSize:kind===true?[28,28]:[23,23],iconAnchor:kind===true?[14,14]:[11,11]})]));
 if(!inspectionPinQuery){
  const list=typeof sharedReady!=='undefined'&&sharedReady?visibleSharedTrees():records.filter(r=>!r.deletedRemote);
  inspectionPinQuery=CampoMapViewport.points(list,{ordered:true});
 }
 const feeders=selectedMapFeeders(),bounds=fieldMap.getBounds().pad(.1),wanted=new Map();
 const visible=inspectionPinQuery(bounds).filter(r=>!feeders.length||feeders.includes(r.feeder)),total=visible.length;
 if(total<=pinLimit){for(const r of visible)wanted.set(r.id,r);}else{const zoom=fieldMap.getZoom(),projected=visible.map(r=>[r,fieldMap.project([Number(r.lat),Number(r.lon)],zoom)]);let cell=80,groups;do{groups=new Map();for(const [r,p] of projected){const key=Math.floor(p.x/cell)+':'+Math.floor(p.y/cell);let group=groups.get(key);if(!group){group={count:0,lat:0,lon:0,minLat:90,minLon:180,maxLat:-90,maxLon:-180};groups.set(key,group);}const lat=Number(r.lat),lon=Number(r.lon);group.count++;group.lat+=lat;group.lon+=lon;group.minLat=Math.min(group.minLat,lat);group.maxLat=Math.max(group.maxLat,lat);group.minLon=Math.min(group.minLon,lon);group.maxLon=Math.max(group.maxLon,lon);}if(groups.size>pinLimit)cell*=2;}while(groups.size>pinLimit);for(const [key,g]of groups){const id='cluster:'+fieldMap.getZoom()+':'+cell+':'+key;wanted.set(id,{id,lat:g.lat/g.count,lon:g.lon/g.count,species:g.count+' árvore(s)',_cluster:{count:g.count,bounds:[[g.minLat,g.minLon],[g.maxLat,g.maxLon]]}});}}
 for(const [id,entry]of inspectionPinEntries)if(!wanted.has(id)){inspectionPins.removeLayer(entry.marker);inspectionPinEntries.delete(id);}
 let hint=$('inspectionPinStatus');if(!hint){hint=document.createElement('p');hint.id='inspectionPinStatus';hint.className='inspection-pin-status';hint.setAttribute('role','status');document.querySelector('.map-canvas').append(hint);}hint.hidden=total<=pinLimit;hint.textContent=total>pinLimit?'Pontos agrupados. Toque em um grupo para ampliar.':'';
 const adding=[];for(const [id,r]of wanted){const old=inspectionPinEntries.get(id);if(!old){adding.push(r);continue;}if(old.record.lat!==r.lat||old.record.lon!==r.lon)old.marker.setLatLng([Number(r.lat),Number(r.lon)]);const regrouped=CampoTreeMapIcon.kind(old.record)!==CampoTreeMapIcon.kind(r);if(regrouped||old.record._cluster?.count!==r._cluster?.count||old.record.veraBase!==r.veraBase||old.record.classe!==r.classe)old.marker.setIcon(inspectionPinIcon(r));if(regrouped||old.record.species!==r.species||old.record.pole!==r.pole||old.record.externalId!==r.externalId)old.marker.setTooltipContent(inspectionPinText(r));old.record=r;}
 let cursor=0;function drawChunk(){if(generation!==inspectionPinGeneration)return;const end=Math.min(cursor+30,adding.length);for(;cursor<end;cursor++){const r=adding[cursor],entry={record:r,marker:L.marker([Number(r.lat),Number(r.lon)],{icon:inspectionPinIcon(r),bubblingMouseEvents:false}).addTo(inspectionPins)};entry.marker.bindTooltip(inspectionPinText(r));entry.marker.on('click',event=>{if(typeof consumeStreetViewClick==='function'&&consumeStreetViewClick(event))return;if(typeof consumeMapRulerClick==='function'&&consumeMapRulerClick(event))return;if(entry.record._cluster){fieldMap.fitBounds(entry.record._cluster.bounds,{padding:[35,35],maxZoom:Math.min(22,fieldMap.getZoom()+3)});return;}sharedPin(entry.record);});inspectionPinEntries.set(r.id,entry);}inspectionPinFrame=cursor<adding.length?requestAnimationFrame(drawChunk):null;}
 if(adding.length)inspectionPinFrame=requestAnimationFrame(drawChunk);else inspectionPinFrame=null;
}

function ensurePackageWorker(){if(packageWorker)return;packageWorker=new Worker('package-worker.js');packageWorker.onerror=()=>{if(packageAccessState==='opening'){handlePackageBusy('Leitor da rede indisponível. Toque em Retomar acesso à rede para tentar novamente.');return;}setNetworkImportBusy(false);if(typeof centralNetworkBusy!=='undefined'){centralNetworkBusy=false;centralButtons();}$('networkImportStatus').textContent='Falha no leitor de pacotes. Verifique cache offline e suporte OPFS do navegador.';$('importLayers').disabled=false;};packageWorker.onmessage=async e=>{const m=e.data;try{if(window.CampoFieldPoleCheck?.receive(m))return;if(typeof CampoFieldSpanQuality!=='undefined'&&CampoFieldSpanQuality.handle(m))return;if(typeof handleUniversalMapSearch==='function'&&handleUniversalMapSearch(m))return;if(typeof handleCentralPackageMessage==='function'&&handleCentralPackageMessage(m))return;if(m.action==='busy'){setNetworkImportBusy(false);if(typeof handlePackageBusy==='function')handlePackageBusy(m.message);return;}if(m.action==='paused'){if(typeof handlePackagePaused==='function')handlePackagePaused();return;}if(m.action==='error'){if(packageAccessState==='opening'){handlePackageBusy(m.message);return;}throw Error(m.message);}if(m.action==='progress'){$('networkImportStatus').textContent=m.message;return;}if(m.action==='zip-list'){setNetworkImportBusy(false);$('zipOptions').hidden=false;$('zipEntry').innerHTML=m.entries.map(x=>`<option value="${x.index}">${esc(x.name)} · ${(x.size/1048576).toFixed(1)} MB</option>`).join('');$('networkImportStatus').textContent=m.entries.length+' GPKG(s) encontrados. Escolha a base.';}else if(m.action==='inspect'){setNetworkImportBusy(false);gpkgLayers=m.layers;$('gpkgOptions').hidden=false;$('geojsonFields').hidden=true;$('layerChoices').innerHTML=gpkgLayers.map((l,i)=>{const p=l.profile;const mapping=p?.mapping||automaticLayerMapping(l);return `<div class="layerchoice"><label><input type="checkbox" data-layer="${i}" checked> ${esc(l.table_name)} · ${l.count.toLocaleString('pt-BR')} feições</label><select aria-label="Classe ${esc(l.table_name)}" data-class="${i}">${['MT','BT','AT','POSTE','EQUIPAMENTO','REDE'].map(c=>`<option ${c===(p?.classification||guessClass(l.table_name,l.geometry_type_name))?'selected':''}>${c}</option>`).join('')}</select><details class="layer-fields"><summary>Referências desta camada${p?' · reconhecida':''}</summary><div class="grid">${[['feeder','Alimentador'],['pole','ID poste'],['span','ID vão'],['voltage','Tensão']].map(([key,title])=>`<label>${title}<select data-layer-field="${i}:${key}"><option value="">Não disponível</option>${l.columns.map(c=>`<option value="${esc(c)}" ${mapping[key]===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`).join('')}</div>${p?.warning?`<p class="hint">${esc(p.warning)}</p>`:''}</details></div>`;}).join('');mappingFields([...new Set(gpkgLayers.flatMap(l=>l.columns))]);$('networkImportStatus').textContent='Confira as camadas. As referências já estão associadas por camada. Abra “Referências desta camada” apenas se precisar ajustar.';}else if(m.action==='configured'){const previous=packageConfig;await req('meta','readwrite',s=>{s.put({},'layerVisibility');s.put(m.config,'gpkgConfig');return s.put(m.config.mapping,'networkMapping');});packageConfig=m.config;layerVisibility={};networkMapping=m.config.mapping;packageReady=true;if(typeof CampoFieldSpanQuality!=='undefined')CampoFieldSpanQuality.refresh();setNetworkImportBusy(false);if(typeof centralNetworkConfigured==='function')centralNetworkConfigured(packageConfig);if(previous)packageWorker.postMessage({action:'prune',paths:[previous.path,previous.indexPath]});networkData={type:'FeatureCollection',features:[]};renderLayerControls();$('gpkgOptions').hidden=true;$('zipOptions').hidden=true;refreshFeeders();fitNetwork();requestNetworkView();$('networkImportStatus').textContent=packageConfig.count.toLocaleString('pt-BR')+' feições indexadas em disco · '+packageConfig.skipped+' ignoradas.';if(packageConfig.warnings.length)$('networkImportStatus').textContent+=' '+packageConfig.warnings.join('; ');tell('Base preparada para consulta offline por área.');if(typeof markPackageAccessReady==='function')markPackageAccessReady();}else if(m.action==='restored'){packageReady=true;restoreFieldNetworkView();if(typeof CampoFieldSpanQuality!=='undefined')CampoFieldSpanQuality.refresh();refreshFeeders();$('networkImportStatus').textContent=packageConfig.count.toLocaleString('pt-BR')+' feições · base em disco recuperada.';if(typeof markPackageAccessReady==='function')markPackageAccessReady();if(typeof queueStreetPreparation==='function')queueStreetPreparation('GPKG recuperado');}else if(m.action==='focus'){if(m.requestId===focusSerial)applyNetworkBounds(m.bounds);}else if(m.action==='block-summary'||m.action==='block-error'){if(typeof handleBlockSummary==='function')handleBlockSummary(m);}else if(m.action==='search-results'||m.action==='search-error'){if(typeof handleNetworkSearch==='function')handleNetworkSearch(m);}else if(m.action==='view-poles'){showFieldPolePreview(m);}else if(m.action==='view'){if(m.requestId!==querySerial)return;networkData=m.collection;renderNetwork(m.requestId);if(m.capped)$('mapstatus').textContent+=' · Vista limitada: aproxime o mapa para exibir todos os detalhes.';}}catch(err){if(packageAccessState==='opening')handlePackageBusy(err.message);setNetworkImportBusy(false);if(typeof centralNetworkBusy!=='undefined'&&centralNetworkBusy){centralNetworkBusy=false;centralButtons();}$('networkImportStatus').textContent='Pacote: '+err.message+' Se for erro de bloqueio, feche outra aba deste aplicativo.';tell('Pacote não concluído: '+err.message);}finally{if(!['progress'].includes(m.action))$('importLayers').disabled=false;}};}
$('openZipEntry').onclick=()=>{setNetworkImportBusy(true);ensurePackageWorker();packageWorker.postMessage({action:'open-zip',index:Number($('zipEntry').value)});$('zipOptions').hidden=true;$('networkImportStatus').textContent='Descompactando GPKG em disco…';};
function restoreFieldNetworkView(){
 if(!fieldViewportMoved&&!origin&&!$('lat').value){
  // Use the extent already calculated and stored at import when all layers are visible.
  const bounds=packageConfig.bounds;
  if(bounds&&[bounds.west,bounds.south,bounds.east,bounds.north].every(Number.isFinite)&&activeLayerNames().length===packageConfig.layers.length&&!selectedMapFeeders().length&&
     !(typeof activeBlockCodes==='function'&&activeBlockCodes().length)&&!(typeof activeNetworkSearch==='function'&&activeNetworkSearch())){
   applyNetworkBounds(bounds);
  }else fitNetwork();
 }
 requestNetworkView(true);
}
function requestNetworkView(immediate=false){
 clearTimeout(queryTimer);
 const ready=()=>packageReady&&packageConfig&&fieldMap&&!document.hidden&&!$('inspect').hidden;
 if(!ready())return;
 const run=()=>{
  if(!ready())return;
  const b=fieldMap.getBounds(),google=$('basemap').value==='google'&&googleMap?.getBounds();
  const bounds=google?{west:google.getSouthWest().lng(),south:google.getSouthWest().lat(),east:google.getNorthEast().lng(),north:google.getNorthEast().lat()}:
   {west:b.getWest(),east:b.getEast(),north:b.getNorth(),south:b.getSouth()};
  if(bounds.west===bounds.east||bounds.south===bounds.north)return;
  const poleLimit=fieldPoleLimit();
  clearFieldPolePreview();
  packageWorker.postMessage({
   action:'view',coalesce:'viewport',bounds,limit:fieldNetworkLimit(),poleLimit,previewPoles:poleLimit>0&&!$('map').hidden,
   feeders:selectedMapFeeders(),blocks:typeof activeBlockCodes==='function'?activeBlockCodes():[],
   visibleLayers:activeLayerNames(),search:typeof activeNetworkSearch==='function'?activeNetworkSearch():null,requestId:++querySerial
  });
 };
 if(immediate===true)run();else queryTimer=setTimeout(run,fieldZoom()>=FIELD_POLE_ZOOM?50:120);
}


function syncFullMapTools(){if(!$('fullBasemap'))return;$('fullBasemap').value=$('basemap').value;$('fullFeeder').innerHTML=$('mapFeederFilter').innerHTML;$('fullFeeder').value=$('mapFeederFilter').value;if($('fullFeedersButton'))$('fullFeedersButton').textContent=mapFeedersLabel();}
$('fullBasemap').onchange=async()=>{$('basemap').value=$('fullBasemap').value;await $('basemap').onchange();};
$('fullFeeder').onchange=()=>{$('mapFeederFilter').value=$('fullFeeder').value;$('mapFeederFilter').onchange();};
$('fullGPS').onclick=()=>$('centerGPS').onclick();$('fullNetwork').onclick=()=>$('fitNetwork').onclick();
document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement===null&&$('mapWorkspace').classList.contains('map-expanded'))setMapFullscreen(false);});

function selectedMapFeeders(){return mapFeederFilters.length?mapFeederFilters:(mapFeederFilterValue?[mapFeederFilterValue]:[]);}
function mapFeedersLabel(){const values=selectedMapFeeders();return values.length?values.length===1?values[0]:values.length+' alimentadores':'Todos os alimentadores';}
function setMapFeeders(values){++focusSerial;++querySerial;mapFeederFilters=[...new Set(values.filter(Boolean))];mapFeederFilterValue=mapFeederFilters.join(', ');if(typeof requestBlockSummary==='function')requestBlockSummary();syncMapFeederFilter();syncFullMapTools();renderNetwork();requestNetworkView();}
let selectedNetworkFeature=null,networkSelection=null,googleSelection=null;
function sameNetworkFeature(a,b){return a===b||(a.id!=null&&a.id===b.id&&a.properties?._layer===b.properties?._layer);}
function clearNetworkSelection(){selectedNetworkFeature=null;if(networkSelection&&fieldMap)fieldMap.removeLayer(networkSelection);networkSelection=null;if(googleSelection)googleSelection.setMap(null);googleSelection=null;}
function highlightNetworkFeature(f){clearNetworkSelection();selectedNetworkFeature=f;if(!f.geometry||!fieldMap)return;if(!fieldMap.getPane('networkSelection')){fieldMap.createPane('networkSelection');fieldMap.getPane('networkSelection').style.zIndex='650';fieldMap.getPane('networkSelection').style.pointerEvents='none';}networkSelection=L.geoJSON(f,{pane:'networkSelection',interactive:false,style:{color:'#ffe600',weight:3,opacity:1,fillColor:'#ffe600',fillOpacity:.2,interactive:false},pointToLayer:(feature,ll)=>L.circleMarker(ll,{pane:'networkSelection',interactive:false,radius:6,color:'#252a20',weight:2,fillColor:'#ffe600',fillOpacity:1})}).addTo(fieldMap);if(googleMap)renderGoogleSelection();}
function renderGoogleSelection(){if(googleSelection)googleSelection.setMap(null);googleSelection=null;if(!selectedNetworkFeature?.geometry)return;googleSelection=new google.maps.Data({map:googleMap});googleSelection.addGeoJson(selectedNetworkFeature);googleSelection.setStyle({strokeColor:'#ffe600',strokeWeight:3,fillColor:'#ffe600',fillOpacity:1,clickable:false,zIndex:1000,icon:{path:google.maps.SymbolPath.CIRCLE,scale:6,fillColor:'#ffe600',fillOpacity:1,strokeColor:'#252a20',strokeWeight:2}});}
