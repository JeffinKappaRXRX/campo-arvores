'use strict';
// Mapa de gestão: árvores potenciais (pontos MO PODA ainda sem árvore cadastrada) junto do parque VERA,
// multifiltros que valem para as duas camadas e para os números, cabeçalho de avanço, seleção por polígono
// e busca ampliada (parque, potencial, endereço). Só leitura: nada aqui grava no servidor.
(()=>{
 const C=window.CampoPotencialMO,$=id=>document.getElementById(id);
 if(!C||typeof GestaoMulti==='undefined'||!$('mapFrame'))return;
 const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const numbers=[0,1].map(digits=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}));
 const num=(value,digits=0)=>numbers[digits].format(value||0);
 const rioBrancoDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco'});
 const upper=value=>String(value??'').trim().toUpperCase();
 const collator=new Intl.Collator('pt-BR',{numeric:true});
 const norm=value=>String(value??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
 const KEY='arbora.gestao.potencial.mapa';
 const saved=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch{return {};}})();
 const allowed=()=>window.CampoControl?.authorized?.();

 // ---------- interface ----------
 const header=document.createElement('div');header.id='potHeader';header.className='pot-header';header.setAttribute('role','status');
 header.innerHTML='<span class="small">Avanço VERA × potencial: carregando…</span>';
 $('mapFrame').before(header);
 const tool=document.createElement('button');tool.type='button';tool.id='potToggle';tool.setAttribute('aria-expanded','false');tool.setAttribute('aria-controls','potMenu');tool.textContent='◈ Potencial';
 $('mapFit')?.before(tool);
 const menu=document.createElement('section');menu.id='potMenu';menu.className='map-popover pot-menu';menu.hidden=true;
 menu.innerHTML=`<h4>Árvores potenciais e filtros do parque</h4>
 <label class="map-check"><input id="potShow" type="checkbox"> Mostrar árvores potenciais (MO PODA ainda sem cadastro)</label>
 <label class="map-check"><input id="potConf" type="checkbox" checked> Mostrar confirmações de campo (✓ tem árvore · ✕ não existe · ? não conseguiu ver)</label>
 <label class="map-check"><input id="potVera" type="checkbox" checked> Aplicar os filtros abaixo também ao parque VERA (mapa, contagem e lista)</label>
 <label class="map-check"><input id="potLink" type="checkbox" checked> Seguir o Painel geral (recorte pronto, trecho e perímetro)</label>
 <div class="pot-filters">
  <label>Polo<select id="potPole"></select></label>
  <label>Cidade<select id="potTown"></select></label>
  <label>Trecho<select id="potSection"></select></label>
  <label>Perímetro<select id="potZone"></select></label>
  <label>Alimentador<select id="potFeeder"></select></label>
  <label>Chave<select id="potBlock"></select></label>
  <label>IDs de poste (vírgula ou espaço)<input id="potPosts" type="search" autocomplete="off" placeholder="12249325 58226689"></label>
 </div>
 <div class="pot-actions"><button type="button" id="potPolygon" aria-pressed="false">⬠ Selecionar por polígono</button><button type="button" id="potFit">Enquadrar filtro</button><button type="button" id="potClear">Limpar filtros</button><button type="button" id="potReload">Atualizar dados</button></div>
 <p id="potLegend" class="small"><span class="pot-icon"></span> Árvore potencial: laranja com contorno tracejado, maior quanto maior o MO do poste (ícone de grupo a partir de 3 MO) · a árvore VERA segue a cor de risco do parque, com contorno branco.</p>
 <div id="potSelection" hidden></div>
 <p id="potStatus" class="small" role="status"></p>`;
 $('parqueMenu').after(menu);
 const style=document.createElement('style');style.textContent=`
 .pot-header{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline;margin:0 0 8px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--soft);font-size:12px}
 .pot-header b{font-size:15px;font-variant-numeric:tabular-nums}.pot-header .pot-pct{color:var(--green);font-weight:700}
 .pot-menu{max-height:min(calc(100% - 75px),720px);overflow:auto;min-width:min(340px,calc(100% - 24px))}
 .pot-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}
 .pot-filters label{font-size:11px}.pot-actions{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
 .pot-icon{display:inline-block;width:16px;height:16px;vertical-align:middle}
 #potSelection{margin-top:8px;padding:8px;border:1px solid var(--line);border-radius:8px;font-size:12px}
 #potSelection ul{max-height:160px;overflow:auto;margin:6px 0;padding-left:16px}
 .pot-extra button{display:block;width:100%;text-align:left;margin:2px 0}
 .pot-extra h5{margin:8px 0 2px;font-size:11px;color:var(--muted)}`;
 document.head.append(style);
 const legendIcon=document.querySelector('#potLegend .pot-icon');if(legendIcon&&typeof CampoTreeMapIcon!=='undefined')legendIcon.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16"><path d="'+CampoTreeMapIcon.path(false)+'" fill="#ff8c1a" stroke="#3b1d00" stroke-width="1.3" stroke-dasharray="2.2 1.6"/></svg>';
 const multi={
  pole:GestaoMulti.mount($('potPole'),'Polo','Todos os polos'),
  town:GestaoMulti.mount($('potTown'),'Cidade','Todas as cidades'),
  section:GestaoMulti.mount($('potSection'),'Trecho','Todos os trechos'),
  zone:GestaoMulti.mount($('potZone'),'Perímetro','Urbano e rural'),
  feeder:GestaoMulti.mount($('potFeeder'),'Alimentador','Todos os alimentadores'),
  block:GestaoMulti.mount($('potBlock'),'Chave','Todas as chaves')
 };
 const picked=id=>[...$(id).selectedOptions].map(option=>option.value).filter(Boolean);
 $('potShow').checked=Boolean(saved.show);$('potConf').checked=saved.conf!==false;
 if(saved.vera===false)$('potVera').checked=false;
 if(saved.link===false)$('potLink').checked=false;
 $('potPosts').value=saved.posts||'';
 let restore={pole:saved.pole||[],town:saved.town||[],section:saved.section||[],zone:saved.zone||[],feeder:saved.feeder||[],block:saved.block||[]};

 // ---------- dados ----------
 let map=null,renderer=null,potentialPins=null,confirmationPins=null,potentialGroups=null,confirmationGroups=null,queryPoints=null,points=[],sources=null,revision=0,towns=new Map(),selection=null,polygon=null,drawing=null,requested=false,timer=0,viewTimer=0;
 const noTrees=[];
 const bridge=()=>window.GestaoVeraBridge;
 function unifiedTrees(){return window.CampoParque?.unifiedSnapshot?.()?.trees||noTrees;}
 function treePostCounts(trees){const out=new Map();for(const t of trees){if(window.CampoParqueRegistros?.previa?.(t))continue;const post=C.postId(t.poste);if(post)out.set(post,(out.get(post)||0)+Math.max(1,Number(t.qtd)||1));}return out;}
 function ensure(force=false){
  const b=bridge();if(!b||!allowed())return;
  if(force||!requested){requested=true;b.load?.(force);b.loadPruning(force);}
 }
 function build(){
  const b=bridge();if(!b?.pruning||!b?.mapped)return false;
  const trees=unifiedTrees(),answers=window.GestaoPruningAnswers?.answers||null;
  const inputs=[b.pruning,b.mapped,b.park,trees,answers,window.CampoT4?.versao];
  if(sources&&inputs.every((value,i)=>value===sources[i]))return true;
  sources=inputs;revision++;
  const local=treePostCounts(trees);
  towns=C.blockMunicipalities(b.park?.totals||[]);
  // Mapeado = conferência do servidor OU árvore do parque/campo no mesmo poste (cai na hora em que alguém cadastra).
  const merged=new Map(b.mapped.trees||[]);for(const [post,count] of local)merged.set(post,Math.max(merged.get(post)||0,count));
  points=(window.CampoT4?.pontos||(list=>list))(C.points(b.pruning.rows||[],merged,b.mapped.complete,towns,answers));
  queryPoints=CampoMapViewport.points(points,{ordered:true});
  return true;
 }
 const sectionOf=value=>String(value??'').replace(/^T/i,'').trim();
 const zoneOf=value=>{const z=upper(value);return z.startsWith('URB')?'URBANO':z.startsWith('RUR')?'RURAL':z;};
 function treeTerritory(t){
  if(t.__potTerr&&t.__potTerr.sig===revision)return t.__potTerr;
  const feeder=upper(t.alimentador),block=upper(t.chave);
  const town=t.municipio?String(t.municipio):towns.get(feeder+'\n'+block)||towns.get(feeder+'\n*')||'';
  const terr={sig:revision,feeder,block,town,pole:town?window.CampoCoverageProjectionCore?.poleFor(town)||'':'',section:sectionOf(t.trecho),zone:zoneOf(t.zona),post:C.postId(t.poste)};
  try{Object.defineProperty(t,'__potTerr',{value:terr,configurable:true,writable:true});}catch{}
  return terr;
 }
 // Vinculado: trecho e perímetro vêm do Painel geral; o recorte pronto marcado lá vale no lugar deles.
 const painel=()=>$('potLink').checked?window.GestaoPanorama?.filtro?.()||null:null;
 const recorte=(id,point)=>Boolean(window.GestaoPanorama?.PRESETS?.[id]?.test(point));
 function current(){
  const P=painel(),livre=P&&!P.preset.length;
  const posts=new Set(String($('potPosts').value||'').split(/[\s,;]+/).map(C.postId).filter(Boolean));
  return {pole:new Set(picked('potPole').map(upper)),town:new Set(picked('potTown').map(upper)),section:new Set(P?livre?P.section:[]:picked('potSection')),zone:new Set(P?livre?P.zone:[]:picked('potZone')),scope:new Set(P?.preset||[]),feeder:new Set(picked('potFeeder')),block:new Set(picked('potBlock')),posts};
 }
 const active=f=>f.scope.size||f.pole.size||f.town.size||f.section.size||f.zone.size||f.feeder.size||f.block.size||f.posts.size;
 function matchTerr(f,{pole,town,section,zone,feeder,block,post}){
  return (!f.scope.size||[...f.scope].some(id=>recorte(id,{section,zone})))&&(!f.pole.size||f.pole.has(upper(pole)))&&(!f.town.size||f.town.has(upper(town)))&&(!f.section.size||f.section.has(section))&&
   (!f.zone.size||f.zone.has(zone))&&(!f.feeder.size||f.feeder.has(feeder))&&(!f.block.size||f.block.has(block))&&(!f.posts.size||f.posts.has(post));
 }
 const pointTerr=p=>({pole:p.pole,town:p.municipality,section:p.section,zone:p.zone,feeder:p.feeder,block:p.block,post:p.post});
 function options(){
  const add=(map,key,label)=>{if(!key)return;const old=map.get(key);if(!old||old===old.toUpperCase()&&label&&label!==label.toUpperCase())map.set(key,label||key);};
  const sets={pole:new Map(),town:new Map(),section:new Map(),zone:new Map(),feeder:new Map(),block:new Map()};
  for(const p of points){add(sets.pole,p.pole);add(sets.town,upper(p.municipality),p.municipality);add(sets.section,p.section,'T'+p.section+(p.section==='4'?' (só BT)':''));add(sets.zone,p.zone,p.zone==='URBANO'?'Urbano':p.zone==='RURAL'?'Rural':p.zone);add(sets.feeder,p.feeder);if(p.block)add(sets.block,p.block);}
  for(const t of unifiedTrees()){const r=treeTerritory(t);add(sets.pole,r.pole);add(sets.town,upper(r.town),r.town);if(r.section)add(sets.section,r.section,'T'+r.section+(r.section==='4'?' (só BT)':''));if(r.zone)add(sets.zone,r.zone,r.zone==='URBANO'?'Urbano':r.zone==='RURAL'?'Rural':r.zone);add(sets.feeder,r.feeder);if(r.block)add(sets.block,r.block);}
  const f=current(),sel=key=>picked('pot'+{pole:'Pole',town:'Town',section:'Section',zone:'Zone',feeder:'Feeder',block:'Block'}[key]);
  for(const key of Object.keys(sets)){
   let entries=[...sets[key]];
   // A lista de cidades, alimentadores e chaves acompanha o polo / a cidade escolhidos.
   if(key==='town'&&f.pole.size)entries=entries.filter(([,town])=>f.pole.has(upper(window.CampoCoverageProjectionCore?.poleFor(town))));
   if((key==='feeder'||key==='block')&&(f.pole.size||f.town.size)){const ok=new Set(points.filter(p=>(!f.pole.size||f.pole.has(upper(p.pole)))&&(!f.town.size||f.town.has(upper(p.municipality)))).map(p=>key==='feeder'?p.feeder:p.block));entries=entries.filter(([value])=>ok.has(value));}
   if(key==='block'&&f.feeder.size){const ok=new Set(points.filter(p=>f.feeder.has(p.feeder)).map(p=>p.block));entries=entries.filter(([value])=>ok.has(value));}
   entries.sort((a,b)=>collator.compare(a[1],b[1]));
   const keep=(sel(key).length?sel(key):restore[key]||[]).filter(value=>sets[key].has(value));
   const P=painel();
   multi[key].set(entries,P&&(key==='section'||key==='zone')?P.preset.length?[]:P[key].filter(value=>sets[key].has(value)):keep);
  }
  mostraVinculo();
  restore={};
 }
 function mostraVinculo(){
  const P=painel();
  for(const id of ['potSection','potZone']){const w=$(id).closest('.msel-campo');if(w){w.style.opacity=P?.55:'';w.title=P?'Segue o Painel geral. Mudar aqui desvincula o mapa.':'';}}
 }
 function treeFilter(){
  if(!$('potVera').checked)return null;
  const f=current();if(!active(f))return null;
  return t=>matchTerr(f,treeTerritory(t));
 }
 function persist(){try{localStorage.setItem(KEY,JSON.stringify({link:$('potLink').checked,show:$('potShow').checked,conf:$('potConf').checked,vera:$('potVera').checked,posts:$('potPosts').value,pole:picked('potPole'),town:picked('potTown'),section:picked('potSection'),zone:picked('potZone'),feeder:picked('potFeeder'),block:picked('potBlock')}));}catch{}}

 // ---------- números do cabeçalho ----------
 // Km da rede já inspecionada (rotas e vistorias, mesma conta da projeção de cobertura) x rede total do recorte.
 function kmOf(f){
  const coverage=bridge()?.coverage||[],rows=coverage.length?coverage:bridge()?.park?.totals||[];let total=0,done=0;
  const territory={...f,posts:new Set()};
  for(const row of rows){
   const town=row.municipality||'',terr={pole:town?window.CampoCoverageProjectionCore?.poleFor(town)||'':'',town,section:String(row.section||''),zone:zoneOf(row.zone),feeder:upper(row.feeder),block:upper(row.block),post:''};
   if(!matchTerr(territory,terr))continue;
   const length=Number(row.total)||0;total+=length;done+=Math.min(length,Number(row.done)||0);
  }
  return {total:total/1000,done:done/1000,ready:rows.length>0,withDone:coverage.length>0};
 }
 function paintHeader(){
  if(!allowed()){header.innerHTML='';return;}
  if(!build()){header.innerHTML='<span class="small">Avanço VERA × potencial: carregando pontos MO PODA…</span>';ensure();return;}
  const f=current(),on=active(f);
  const trees=unifiedTrees(),treeList=on?trees.filter(t=>matchTerr(f,treeTerritory(t))):trees;
  const mapped=treeList.reduce((s,t)=>s+Math.max(1,Number(t.qtd)||1),0),vera=treeList.filter(t=>t.origem!=='Campo (prévia)').length;
  const pts=on?points.filter(p=>matchTerr(f,pointTerr(p))):points,todo=pts.filter(p=>p.state==='a_mapear');
  const mo=todo.reduce((s,p)=>s+p.mo,0),pct=mapped+mo?100*mapped/(mapped+mo):0,km=kmOf(f);
  const answered=pts.filter(p=>p.answer),today=rioBrancoDate.format(new Date());
  const yes=answered.filter(p=>p.answer.answer==='existe'),no=answered.filter(p=>p.answer.answer==='nao_existe'),unk=answered.filter(p=>p.answer.answer==='nao_verificado');
  const confTrees=yes.reduce((s,p)=>s+(Number(p.answer.trees)||0),0),todayN=answered.filter(p=>p.answer.createdAt&&Number.isFinite(Date.parse(p.answer.createdAt))&&rioBrancoDate.format(new Date(p.answer.createdAt))===today).length;
  const filterLine=on?`<span class="pot-filter-on" style="flex-basis:100%;background:#fff3cd;color:#5d3200;border-radius:8px;padding:4px 10px">⚠ Filtro ativo: ${escHtml(describeFilter()||'recorte')} <button type="button" class="secondary" id="potHeaderClear">Limpar filtros</button></span>`:'';
  const vinculo=`<label class="small" style="flex-basis:100%;display:flex;align-items:center;gap:6px;margin:0;cursor:pointer"><input id="potLinkTop" type="checkbox" style="width:auto;margin:0"${$('potLink').checked?' checked':''}> Mapa segue o Painel geral (recorte, trecho e perímetro)</label>`;
  header.innerHTML=vinculo+filterLine+`<span>${on?'Filtro':'Geral'} · Parque mapeado <b>${num(mapped)}</b> árvores <span class="small">(${num(vera)} registros VERA + ${num(treeList.length-vera)} do campo)</span></span>
  <span>Parque potencial <b>${num(mo)}</b> MO em ${num(todo.length)} postes</span>
  <span>Avanço VERA <b class="pot-pct">${num(pct,1)}%</b> <span class="small">mapeado ÷ (mapeado + potencial)</span></span>
  <span>Rede inspecionada ${km.ready?(km.withDone?`<b>${num(km.done,1)} km</b> de ${num(km.total,1)} km <b class="pot-pct">${num(km.total?100*km.done/km.total:0,1)}%</b>`:`<span class="small">calculando · rede ${num(km.total,1)} km</span>`):'<span class="small">aguardando cadastro de vãos</span>'}</span>
  <span>Confirmações de campo <b>${num(answered.length)}</b> pontos <span class="small">(✓ ${num(yes.length)} com ${num(confTrees)} árvores · ✕ ${num(no.length)} não existe · ? ${num(unk.length)} a voltar)</span> · hoje <b>${num(todayN)}</b></span>`;
  $('potHeaderClear')?.addEventListener('click',()=>$('potClear')?.click());
  $('potLinkTop').onchange=event=>{$('potLink').checked=event.target.checked;refresh();};
 }
 function escHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

 // ---------- camada no mapa ----------
 function radius(mo){return Math.max(6,Math.min(14,5+Math.sqrt(mo)*1.7));}
 // Árvore potencial: mesmo desenho de árvore do parque, mas laranja com contorno escuro tracejado
 // (o parque VERA usa cor de risco com contorno branco). Grupo de árvores quando o poste tem 3 MO ou mais.
 let PotTree=null;
 function potTree(ll,options){
  if(!PotTree)PotTree=L.CircleMarker.extend({_updatePath(){const r=this._renderer;if(!r._drawing||this._empty())return;GestaoGrupos.stamp(r._ctx,this._point,this._radius,{grouped:this.options.grouped,fill:'#ff8c1a',halo:'#fff4e6',haloWidth:3.2,line:'#3b1d00',dash:[2.2,1.6]});}});
  return new PotTree(ll,options);
 }
 function popup(p){
  const local=treePostCounts().get(p.post)||0,os=[...p.orders.values()].sort((a,b)=>String(b.day).localeCompare(String(a.day))).slice(0,6);
  return `<strong>Poste ${esc(p.id)}</strong><br>Potencial: <b>${num(p.mo)} MO</b> · árvores já cadastradas no poste: ${num(Math.max(local,p.mapped||0))}<br>${esc(p.pole||'Sem polo')} · ${esc(p.municipality||'—')} · ${esc(p.zone||'')} · T${esc(p.section)}<br>${esc(p.feeder)} / ${esc(p.block||'sem chave')}<br><span class="small">${os.map(o=>esc(o.order)+(o.day?' · '+o.day.split('-').reverse().join('/'):'')+(o.quantity!=null?' · QTD '+o.quantity:'')+(o.status==='pendente'?' · pendente':'')).join('<br>')}</span>${p.lat!=null?`<br><a href="https://www.google.com/maps?q=${p.lat.toFixed(7)},${p.lon.toFixed(7)}" target="_blank" rel="noopener">Abrir no Google Maps</a>`:''}`;
 }
 const CONF={existe:['#1b8a3a','✓'],nao_existe:['#6b6b6b','✕'],nao_verificado:['#1565c0','?']};
 function confPopup(p){const a=p.answer,when=a.createdAt?new Date(a.createdAt).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco'}):'';
  return `<b>Poste ${escHtml(p.post)}</b><br>${a.answer==='existe'?`✓ Tem árvore: <b>${escHtml(a.trees)}</b>`:a.answer==='nao_existe'?'✕ Não existe mais':'? Não conseguiu ver: '+escHtml(a.reason||'')}<br>${escHtml(a.actorName||'')} · ${escHtml(when)}${a.confirmationMode==='admin_remote'?' · Confirmação administrativa':a.distance!=null?' · GPS a '+escHtml(a.distance)+' m':''}<br><span class="small">${escHtml(p.municipality||'')} · ${escHtml(p.feeder)} / ${escHtml(p.block||'')} · MO ${escHtml(p.mo)}</span>`;}
 const confIcons=new Map();
 function confirmationPin(p){
  const kind=p.answer.answer,[color,mark]=CONF[kind]||['#999','•'];
  if(!confIcons.has(kind))confIcons.set(kind,L.divIcon({className:'',iconSize:[22,22],iconAnchor:[11,11],html:`<div style="width:22px;height:22px;border-radius:50%;background:${color};color:#fff;border:2px solid #fff;box-shadow:0 1px 3px #0007;font:700 13px/18px sans-serif;text-align:center">${mark}</div>`}));
  return L.marker([p.lat,p.lon],{pane:'potConfPane',icon:confIcons.get(kind),title:'Poste '+p.post})
   .on('click',event=>{if(drawing)return;L.DomEvent.stopPropagation(event.originalEvent||event);L.popup({maxWidth:320}).setLatLng([p.lat,p.lon]).setContent(confPopup(p)).openOn(map);});
 }
 function potentialPin(p){
  return potTree([p.lat,p.lon],{renderer,radius:radius(p.mo),grouped:p.mo>=3,color:'#3b1d00',weight:1,fillColor:'#ff8c1a',fillOpacity:.9})
   .on('click',event=>{if(drawing)return;L.DomEvent.stopPropagation(event.originalEvent||event);L.popup({maxWidth:320}).setLatLng([p.lat,p.lon]).setContent(popup(p)).openOn(map);});
 }
 window.addEventListener('pot-focus',event=>{
  const p=points.find(x=>x.post===event.detail?.post);if(!map||!p||p.lat==null)return;
  if(!$('potConf').checked){$('potConf').checked=true;persist();}
  $('mapFrame')?.scrollIntoView({block:'center'});map.setView([p.lat,p.lon],Math.max(map.getZoom(),18));paintLayer();
  if(p.answer)L.popup({maxWidth:320}).setLatLng([p.lat,p.lon]).setContent(confPopup(p)).openOn(map);
 });
 function paintLayer(){
  if(!map||!allowed())return;
  const show=$('potShow').checked,confirmations=$('potConf').checked;
  if(!show){potentialPins.clear();potentialGroups.clear();}
  if(!confirmations){confirmationPins.clear();confirmationGroups.clear();}
  if((!show&&!confirmations)||!queryPoints)return;
  const f=current(),zoom=map.getZoom(),inView=queryPoints(map.getBounds().pad(.15)),visible=active(f)?inView.filter(p=>matchTerr(f,pointTerr(p))):inView;
  if(confirmations)paintGrouped(visible.filter(p=>p.answer),zoom,confirmationPins,confirmationGroups,'confirmações de campo');
  if(!show)return;
  const list=visible.filter(p=>p.state==='a_mapear').sort((a,b)=>a.mo-b.mo);
  const grouped=paintGrouped(list,zoom,potentialPins,potentialGroups,'postes com árvore potencial');
  $('potStatus').textContent=`${num(list.length)} postes potenciais nesta vista`+(grouped?', agrupados por área. Clique em um número laranja ou aproxime para ver um a um.':'.');
 }
 // De longe um número por área; de perto cada poste.
 function paintGrouped(list,zoom,pins,groups,name){
  if(list.length<=GestaoGrupos.limit(zoom)){groups.clear();pins.update(new Map(list.map(p=>[p.id,p])));return false;}
  const alone=new Map(),wanted=new Map();
  for(const group of GestaoGrupos.clusters(list.map(p=>({lat:p.lat,lon:p.lon,kind:'mo',ref:p})),zoom)){
   if(group.only){alone.set(group.only.ref.id,group.only.ref);continue;}
   group.label=num(group.count)+' '+name+' · clique para ampliar';wanted.set(group.key,group);
  }
  pins.update(alone);groups.update(wanted);return true;
 }
 // Aviso no painel de risco/parque quando os filtros do mapa estão recortando o parque VERA (senão os números parecem errados).
 function describeFilter(){
  const f=current(),parts=[];
  const list=(label,id)=>{const v=picked(id);if(v.length)parts.push(label+': '+(v.length>3?v.slice(0,3).join(', ')+' +'+(v.length-3):v.join(', ')));};
  if(f.scope.size)parts.push('Recorte: '+[...f.scope].map(id=>window.GestaoPanorama.PRESETS[id].label).join(' + '));
  list('Polo','potPole');list('Cidade','potTown');list('Trecho','potSection');list('Zona','potZone');list('Alimentador','potFeeder');list('Chave','potBlock');
  if(f.posts.size)parts.push(f.posts.size+' poste(s) por ID');
  return parts.join(' · ');
 }
 function paintNotice(on){
  const host=$('riscoCards');if(!host)return;
  let box=$('potVeraNotice');
  if(!on){box?.remove();return;}
  if(!box){box=document.createElement('p');box.id='potVeraNotice';box.style.cssText='margin:0 0 10px;padding:8px 12px;border-radius:8px;background:#fff3cd;color:#5d3200;font-size:13px';host.before(box);}
  box.innerHTML='⚠ <b>Os números abaixo estão recortados pelo filtro do mapa</b> ('+describeFilter().replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))+'). <button type="button" id="potVeraOff" class="secondary">Ver o parque inteiro</button>';
  $('potVeraOff').onclick=()=>{$('potVera').checked=false;refresh();};
 }
 let appliedFilter='';
 function applyTreeFilter(){
  const fn=treeFilter(),key=fn?revision+JSON.stringify(Object.values(current()).map(values=>[...values])):'';
  if(key===appliedFilter)return;
  appliedFilter=key;window.CampoParque?.setExtraFilter?.(fn);paintNotice(Boolean(fn));
 }
 function refresh(){if(!allowed())return;build()&&options();applyTreeFilter();paintHeader();paintLayer();persist();}
 function attach(leaflet){
  if(map===leaflet)return;
  map=leaflet;map.createPane('potencialPane').style.zIndex='630';
  renderer=L.canvas({pane:'potencialPane',padding:.3});
  potentialPins=CampoMapViewport.markers(L.layerGroup().addTo(map),potentialPin,{batch:180});
  map.createPane('potConfPane').style.zIndex='660';
  confirmationPins=CampoMapViewport.markers(L.layerGroup().addTo(map),confirmationPin,{batch:60});
  const grouping=options=>CampoMapViewport.markers(L.layerGroup().addTo(map),group=>GestaoGrupos.marker(group,{...options,ignore:()=>Boolean(drawing)}),{batch:120,same:GestaoGrupos.same});
  map.createPane('potGroupPane').style.zIndex='638';
  potentialGroups=grouping({pane:'potGroupPane',kind:'pot-cluster',offset:[38,8]});
  confirmationGroups=grouping({pane:'potGroupPane',kind:'conf-cluster',offset:[-38,8],prefix:'✓ '});
  map.on('moveend',()=>{clearTimeout(viewTimer);viewTimer=setTimeout(paintLayer,100);});
  ensure();refresh();
 }

 // ---------- seleção por polígono ----------
 function inside(lat,lon,ring){let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if(((yi>lat)!==(yj>lat))&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)hit=!hit;}return hit;}
 function stopDrawing(){drawing=null;$('potPolygon').setAttribute('aria-pressed','false');$('potPolygon').textContent='⬠ Selecionar por polígono';window.CampoControlMap?.pickOutlet?.(null);}
 function startDrawing(){
  if(!map)return;
  if(drawing){finishPolygon();return;}
  polygon?.remove();polygon=null;selection=null;$('potSelection').hidden=true;
  const ok=window.CampoControlMap?.pickOutlet?.((point)=>{drawing.ring.push(point);drawing.line.setLatLngs(drawing.ring.map(([lon,lat])=>[lat,lon]));$('potStatus').textContent=`${drawing.ring.length} vértices · clique em "Concluir polígono" (ou Enter) para selecionar.`;return false;});
  if(ok===false){$('potStatus').textContent='Termine a marcação em andamento no mapa antes de desenhar o polígono.';return;}
  drawing={ring:[],line:L.polyline([],{color:'#1565c0',weight:2,dashArray:'5 4'}).addTo(map)};
  $('potPolygon').setAttribute('aria-pressed','true');$('potPolygon').textContent='✓ Concluir polígono';
  $('potStatus').textContent='Clique no mapa para marcar os vértices do polígono. Esc cancela.';
 }
 function finishPolygon(){
  if(!drawing)return;
  const ring=drawing.ring;drawing.line.remove();stopDrawing();
  if(ring.length<3){$('potStatus').textContent='O polígono precisa de pelo menos 3 vértices.';return;}
  polygon=L.polygon(ring.map(([lon,lat])=>[lat,lon]),{color:'#1565c0',weight:2,fillOpacity:.06}).addTo(map);
  const f=current(),useFilters=$('potVera').checked;
  const trees=unifiedTrees().filter(t=>t.lat!=null&&t.lat!==''&&inside(Number(t.lat),Number(t.lon),ring)&&(!useFilters||matchTerr(f,treeTerritory(t))));
  const pots=points.filter(p=>p.state==='a_mapear'&&p.lat!=null&&inside(p.lat,p.lon,ring)&&matchTerr(f,pointTerr(p)));
  selection={trees,pots,ring};
  $('potStatus').textContent='Polígono concluído.';
  paintSelection();
 }
 function paintSelection(){
  if(!selection)return;
  const {trees,pots}=selection,mo=pots.reduce((s,p)=>s+p.mo,0),qty=trees.reduce((s,t)=>s+Math.max(1,Number(t.qtd)||1),0);
  const posts=[...new Set([...pots.map(p=>p.id),...trees.map(t=>t.poste?'226-'+C.postId(t.poste):'').filter(Boolean)])];
  $('potSelection').hidden=false;
  $('potSelection').innerHTML=`<strong>Seleção do polígono</strong><br>Parque mapeado: <b>${num(qty)}</b> árvores em ${num(trees.length)} registros · Potencial: <b>${num(mo)}</b> MO em ${num(pots.length)} postes · avanço ${num(qty+mo?100*qty/(qty+mo):0,1)}%
  <ul>${pots.slice().sort((a,b)=>b.mo-a.mo).slice(0,200).map(p=>`<li>Potencial ${esc(p.id)} · ${num(p.mo)} MO · ${esc(p.feeder)} / ${esc(p.block)}</li>`).join('')}${trees.slice(0,200).map(t=>`<li>VERA ${esc(t.id)} · ${esc(t.especies||'Árvore')} · poste ${esc(t.poste||'—')} · ${esc(t.classe||'')}</li>`).join('')}</ul>
  <div class="pot-actions"><button type="button" id="potSelCsv">Baixar seleção (CSV)</button><button type="button" id="potSelPosts">Filtrar por estes ${num(posts.length)} postes</button><button type="button" id="potSelClear">Limpar seleção</button></div>`;
  $('potSelCsv').onclick=downloadSelection;
  $('potSelPosts').onclick=()=>{$('potPosts').value=posts.map(id=>id.replace(/^226-/,'')).join(' ');refresh();};
  $('potSelClear').onclick=()=>{selection=null;polygon?.remove();polygon=null;$('potSelection').hidden=true;};
 }
 function downloadSelection(){
  if(!selection)return;
  const cell=value=>{let text=String(value??'');if(/^[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
  const rows=[['TIPO','ID','POSTE','QTD / MO','ESPÉCIE','CLASSE','ALIMENTADOR','CHAVE','CIDADE','POLO','TRECHO','PERÍMETRO','LATITUDE','LONGITUDE']];
  for(const p of selection.pots)rows.push(['POTENCIAL',p.id,p.post,p.mo,'','',p.feeder,p.block,p.municipality,p.pole,'T'+p.section,p.zone,p.lat,p.lon]);
  for(const t of selection.trees){const r=treeTerritory(t);rows.push([t.origem||'VERA',t.id,t.poste||'',Math.max(1,Number(t.qtd)||1),t.especies||'',t.classe||'',r.feeder,r.block,r.town,r.pole,r.section?'T'+r.section:'',r.zone,t.lat,t.lon]);}
  const url=URL.createObjectURL(new Blob(['﻿'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='arbora-selecao-poligono.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 document.addEventListener('keydown',event=>{if(!drawing)return;if(event.key==='Escape'){drawing.line.remove();stopDrawing();$('potStatus').textContent='Polígono cancelado.';}else if(event.key==='Enter'){event.preventDefault();finishPolygon();}});

 // ---------- busca ampliada (parque VERA, potencial e endereço) ----------
 const extra=document.createElement('div');extra.className='pot-extra';$('mapResults')?.before(extra);
 // Texto pesquisável de cada registro, montado uma vez: a busca responde enquanto se digita, como no app de inspeção.
 const searchText=new WeakMap();
 const haystack=(record,values)=>{let entry=searchText.get(record);if(entry?.revision!==revision)searchText.set(record,entry={revision,text:norm(values().filter(v=>v!=null&&v!=='').join(' '))});return entry.text;};
 let typing=0;
 $('mapQuery')?.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(()=>{if($('mapQuery').value.trim().length<2){extra.innerHTML='';return;}$('mapResults').replaceChildren();localSearch();$('mapSearchStatus').textContent='Enter ou Buscar consulta também a rede e os cadastros no servidor.';},250);});
 $('mapSearchForm')?.addEventListener('submit',()=>{clearTimeout(typing);localSearch();});
 function localSearch(){
  extra.innerHTML='';
  const text=$('mapQuery').value.trim();if(!text||!allowed())return;
  try{const parsed=CampoMapSearch.parse(text);if(parsed)return;}catch{return;}
  const q=norm(text),terms=q.split(/\s+/).filter(Boolean).slice(0,5);
  const hit=(record,values)=>{const hay=haystack(record,values);return terms.every(term=>hay.includes(term));};
  const first=(list,limit,test)=>{const out=[];for(const item of list){if(test(item)){out.push(item);if(out.length>=limit)break;}}return out;};
  build();
  const trees=first(unifiedTrees(),12,t=>hit(t,()=>[t.id,t.especies,t.poste,t.vao,t.chave,t.alimentador,t.municipio,t.logradouro,t.classe,treeTerritory(t).town]));
  const pots=points.filter(p=>p.state==='a_mapear'&&hit(p,()=>[p.id,p.post,p.feeder,p.block,p.municipality,p.pole])).sort((a,b)=>b.mo-a.mo).slice(0,12);
  const html=[];
  if(trees.length)html.push('<h5>Parque mapeado (VERA e campo)</h5>'+trees.map((t,i)=>`<button type="button" data-pot-tree="${i}">${esc(t.especies||'Árvore')} · ${esc(t.id)} · poste ${esc(t.poste||'—')} · ${esc(t.alimentador||'')}</button>`).join(''));
  if(pots.length)html.push('<h5>Árvores potenciais (MO PODA)</h5>'+pots.map((p,i)=>`<button type="button" data-pot-point="${i}">Poste ${esc(p.id)} · ${num(p.mo)} MO · ${esc(p.feeder)} / ${esc(p.block)} · ${esc(p.municipality)}</button>`).join(''));
  html.push(`<button type="button" data-pot-address>Procurar "${esc(text)}" como endereço / logradouro</button>`);
  extra.innerHTML=html.join('');
  extra.querySelectorAll('[data-pot-tree]').forEach(b=>b.onclick=()=>{const t=trees[Number(b.dataset.potTree)];if(t.lat!=null&&t.lat!=='')window.CampoControlMap?.locate?.({lat:Number(t.lat),lon:Number(t.lon),species:(t.especies||'Árvore')+' · '+t.id},null);window.CampoParque?.openTree?.(t.id);});
  extra.querySelectorAll('[data-pot-point]').forEach(b=>b.onclick=()=>{const p=pots[Number(b.dataset.potPoint)];if(!$('potShow').checked){$('potShow').checked=true;refresh();}if(p.lat!=null){window.CampoControlMap?.locate?.({lat:p.lat,lon:p.lon,species:'Potencial · poste '+p.id+' · '+p.mo+' MO'},null);setTimeout(()=>map&&L.popup({maxWidth:320}).setLatLng([p.lat,p.lon]).setContent(popup(p)).openOn(map),400);}});
  extra.querySelector('[data-pot-address]').onclick=async()=>{
   const box=document.createElement('div');extra.append(box);box.textContent='Procurando endereço…';
   try{const r=await window.CampoControl.api('/api/map/search',{query:text});box.innerHTML='';
    for(const place of r.results||[]){const b=document.createElement('button');b.type='button';b.textContent=place.title+' · '+place.detail;b.onclick=()=>window.CampoControlMap?.locate?.({...place,species:place.title},null);box.append(b);}
    if(!(r.results||[]).length)box.textContent='Nenhum endereço encontrado.';}catch(e){box.textContent=e.message;}
  };
 };

 // ---------- eventos ----------
 $('potToggle').onclick=()=>{
  const open=menu.hidden;
  for(const [b,p] of [['mapMenuToggle','mapMenu'],['parqueToggle','parqueMenu'],['mapSearchToggle','mapSearch']]){$(p).hidden=true;$(b)?.setAttribute('aria-expanded','false');}
  menu.hidden=!open;tool.setAttribute('aria-expanded',String(open));
  if(open){ensure();refresh();}
 };
 for(const id of ['mapMenuToggle','parqueToggle','mapSearchToggle'])$(id)?.addEventListener('click',()=>{menu.hidden=true;tool.setAttribute('aria-expanded','false');});
 menu.addEventListener('change',event=>{
  if(event.target.closest('#potSelection'))return;
  // Escolheu trecho ou perímetro no próprio mapa: o mapa passa a ter filtro próprio.
  if(['potSection','potZone'].includes(event.target.id))$('potLink').checked=false;
  refresh();
 });
 window.addEventListener('gestao-panorama-filtro',()=>{if($('potLink').checked)refresh();});
 $('potPosts').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(refresh,400);});
 $('potPolygon').onclick=startDrawing;
 $('potClear').onclick=()=>{$('potLink').checked=false;for(const [key,id] of [['pole','potPole'],['town','potTown'],['section','potSection'],['zone','potZone'],['feeder','potFeeder'],['block','potBlock']])multi[key].set([...$(id).options].filter(o=>o.value).map(o=>[o.value,o.textContent]),[]);$('potPosts').value='';restore={};refresh();};
 $('potReload').onclick=()=>{sources=null;ensure(true);$('potStatus').textContent='Atualizando pontos MO PODA e conferência dos cadastros…';};
 $('potFit').onclick=()=>{
  if(!map||!build())return;const f=current(),ll=[];
  if($('potShow').checked)for(const p of points)if(p.state==='a_mapear'&&p.lat!=null&&matchTerr(f,pointTerr(p)))ll.push([p.lat,p.lon]);
  for(const t of unifiedTrees())if(t.lat!=null&&t.lat!==''&&matchTerr(f,treeTerritory(t)))ll.push([Number(t.lat),Number(t.lon)]);
  if(ll.length)map.fitBounds(L.latLngBounds(ll),{padding:[35,55],maxZoom:18});
 };
 window.addEventListener('gestao-vera-data',()=>{clearTimeout(timer);timer=setTimeout(refresh,150);});
 window.addEventListener('campo-unified-data',()=>{clearTimeout(timer);timer=setTimeout(refresh,150);});
 window.addEventListener('campo-control-logout',()=>{points=[];sources=null;queryPoints=null;appliedFilter='';requested=false;selection=null;clearTimeout(viewTimer);for(const layer of [potentialPins,confirmationPins,potentialGroups,confirmationGroups])layer?.clear();polygon?.remove();header.innerHTML='';window.CampoParque?.setExtraFilter?.(null);paintNotice(false);});
 const wait=setInterval(()=>{if(!window.CampoControlMap)return;window.CampoControlMap.onAvailable(leaflet=>{clearInterval(wait);attach(leaflet);});},800);
 window.CampoPotencialMapa={refresh,selection:()=>selection};
})();
