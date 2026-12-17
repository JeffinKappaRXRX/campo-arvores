'use strict';
// Central › Árvores e equipe de poda: Plano de Poda MT (réplica otimizada da página "PLANO DE PODA MT" do BI V1).
// Inspeção e poda lado a lado (uma não multiplica a outra), ciclo parametrizado, todas as chaves T1/T2,
// lista de inspeção na ordem de prioridade com exportação para abrir OS no SGM e fila para a programação.
(()=>{
 const C=typeof Central!=='undefined'?Central:window.Central,P=window.PlanoPodaMT;if(!C||!P)return;
 if(!C.views)C.views={};const V=C.views,{esc,num}=C,$=id=>document.getElementById(id);
 const anterior=V.poda;
 if(anterior)V.podaequipe={...anterior,titulo:'Parque VERA e equipe de poda'};
 const pct=(v,d=0)=>v==null||!Number.isFinite(v)?'—':(v*100).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d})+'%';
 const dBR=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'—';
 const hojeISO=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Rio_Branco'}).format(new Date());
 const KEY_F='arbora.ppmt.filtros.v1',KEY_FILA='arbora.central.filaProgramacao.v1';
 const ler=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}},grava=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
 const PADRAO={trecho:['1','2'],ciclo:'Ciclo 2 2026'};
 let F={...PADRAO,...ler(KEY_F,{})};
 let dados=null,meta=null,carregando=null,erro='',memo=null,mapa=null,abertos=new Set(),aba='painel';
 // ---------- Base na nuvem (partes gzip em base64) ----------
 async function carrega(forcar){
  if(carregando&&!forcar)return carregando;
  carregando=(async()=>{try{
   meta=await C.api('/api/central/plano-poda-mt?n='+Date.now());erro='';
   if(!meta.gen){dados=null;return;}
   if(dados&&dados._gen===meta.gen&&!forcar)return;
   let b64='';for(let i=0;i<meta.parts;i++){const r=await C.api('/api/central/plano-poda-mt?gen='+encodeURIComponent(meta.gen)+'&part='+i);b64+=r.body;}
   const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),txt=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
   dados=JSON.parse(txt);dados._gen=meta.gen;memo=null;
  }catch(e){erro=e.message||'Não foi possível ler a base do plano.';}})();
  try{await carregando;}finally{carregando=null;}
 }
 async function envia(dataset,info,status){
  const gz=await new Response(new Blob([JSON.stringify(dataset)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(),u8=new Uint8Array(gz);
  let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));
  const b64=btoa(s),tam=900000,parts=Math.ceil(b64.length/tam),gen='ppmt-'+new Date().toISOString().replace(/\D/g,'').slice(0,14);
  for(let i=0;i<parts;i++){status('Enviando parte '+(i+1)+' de '+parts+'…');await C.apiPost('/api/central/plano-poda-mt',{action:'part',gen,part:i,data:b64.slice(i*tam,(i+1)*tam)});}
  await C.apiPost('/api/central/plano-poda-mt',{action:'commit',gen,parts,info});
 }
 // ---------- Ciclos: premissas compartilhadas (Data marco e premissas) ----------
 function ciclos(){return P.CICLOS_PADRAO.map((c,i)=>{const k='ppmt.c'+(i+1)+'.',pv=n=>{const v=C.prem?.(k+n);return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:null;};return {...c,inicio:pv('inicio')||c.inicio,fim:pv('fim')||c.fim,marco:pv('marco')||c.marco};});}
 const incluirMC=()=>String(C.prem?.('ppmt.incluirMC')||'')==='sim';
 const diasAlerta=()=>{const v=Number(C.prem?.('ppmt.diasAlertaOS'));return Number.isFinite(v)&&v>0?v:30;};
 function calc(){const cs=ciclos(),ciclo=cs.find(c=>c.nome===F.ciclo)||cs[cs.length-1],chave=JSON.stringify([dados._gen,ciclo,incluirMC(),diasAlerta(),hojeISO()]);if(memo?.chave===chave)return memo.r;const r=P.calcula(dados,{ciclo,incluirMC:incluirMC(),hoje:hojeISO(),diasAlertaOS:diasAlerta()});memo={chave,r};return r;}
 // ---------- Filtros ----------
 const lista=v=>Array.isArray(v)?v:v?[v]:[],em=(f,v)=>!lista(f).length||lista(f).includes(String(v??''));
 const semAc=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 const acaoDe=k=>k.acao||(k.lista?'':'Fora da lista do BI');
 const prioDe=k=>k.prioBI==null?'Sem prioridade (sem GUT)':String(k.prioBI);
 function passaChave(k){
  return em(F.trecho,k.t)&&em(F.polo,k.polo)&&em(F.mun,k.mun)&&em(F.conj,k.conj)&&em(F.alim,k.alim)&&em(F.prio,prioDe(k))&&em(F.acao,acaoDe(k))&&em(F.sit,k.sitInsp)&&em(F.lista,k.lista?'Sim':'Não')&&em(F.frente,k.frente||'Sem frente')
   &&(!F.chave||semAc(k.c).includes(semAc(F.chave)))&&(!F.end||semAc((k.bairro||'')+' '+(k.logr||'')+' '+(k.perim||'')).includes(semAc(F.end)))&&(!F.alerta||(k.alertas||[]).some(a=>a.startsWith(F.alerta)));
 }
 const tipoPoda=o=>o.lv&&o.lm?'LV + LM':o.lv?'Linha viva':o.lm?'Linha morta':'Sem MO (1 árvore)';
 function passaOS(o){return em(F.status,o.st==='E'?'Executada':'Pendente')&&em(F.prazo,o.prazo||'Executada')&&em(F.tipo,tipoPoda(o));}
 function recorte(r){
  const ks=r.chaves.filter(passaChave),set=new Set(ks.map(k=>k.c)),filtrandoOS=lista(F.status).length||lista(F.prazo).length||lista(F.tipo).length;
  const podas=r.podas.filter(o=>set.has(o.c)&&passaOS(o));
  if(!filtrandoOS)return {ks,podas};
  const comOS=new Set(podas.map(o=>o.c));return {ks:ks.filter(k=>comOS.has(k.c)),podas};
 }
 function opcoes(r){
  const u=(f,ord)=>[...new Set(r.chaves.map(f).filter(v=>v!=null&&v!==''))].map(String).sort(ord||((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true})));
  return {
   trecho:[['1','T1'],['2','T2'],['3','T3']],polo:u(k=>k.polo).map(v=>[v,v]),mun:u(k=>k.mun).map(v=>[v,v]),conj:u(k=>k.conj).map(v=>[v,v]),alim:u(k=>k.alim).map(v=>[v,v]),
   prio:u(prioDe).map(v=>[v,/^\d$/.test(v)?(v==='0'?'0 · reincidente':v):v]),acao:u(acaoDe).map(v=>[v,v]),frente:u(k=>k.frente||'Sem frente').map(v=>[v,v]),
   sit:[['Inspecionada','Inspecionada no ciclo'],['OS de inspeção aberta','OS de inspeção aberta'],['Criar OS','Criar OS de inspeção']],lista:[['Sim','Na lista do BI'],['Não','Fora da lista do BI']],
   status:[['Pendente','Pendente'],['Executada','Executada no ciclo']],prazo:[['Fora do Prazo','Fora do prazo'],['Urgente (< 30 dias)','Urgente (< 30 dias)'],['Dentro do Prazo','Dentro do prazo'],['Executada','Executada']],
   tipo:[['Linha viva','Linha viva'],['Linha morta','Linha morta'],['LV + LM','LV + LM'],['Sem MO (1 árvore)','Sem MO (1 árvore)']]
  };
 }
 const rotulo=(marc,opts)=>!marc.length?'Todos':marc.length===1?(opts.find(o=>o[0]===marc[0])?.[1]||marc[0]):marc.length+' selecionados';
 function msel(k,t,opts){const marc=lista(F[k]);return `<div class="ppmt-campo"><span>${esc(t)}</span><details class="ppmt-msel" data-k="${k}"><summary>${esc(rotulo(marc,opts))}</summary><div class="ppmt-pop">${opts.length>8?'<input type="search" class="ppmt-busca" placeholder="Buscar" aria-label="Buscar">':''}<div class="ppmt-acoes"><button type="button" data-ms="todos">Marcar todas</button><button type="button" data-ms="nenhum">Limpar</button></div><div class="ppmt-lista">${opts.map(([a,b])=>`<label><input type="checkbox" value="${esc(a)}" ${marc.includes(String(a))?'checked':''}><span>${esc(b)}</span></label>`).join('')}</div></div></details></div>`;}
 function barraFiltros(r){const o=opcoes(r),cs=ciclos();return `<div class="ppmt-filtros">
  <label class="ppmt-campo"><span>Ciclo</span><select data-f="ciclo">${cs.map(c=>`<option value="${esc(c.nome)}" ${c.nome===F.ciclo?'selected':''}>${esc(c.nome)}</option>`).join('')}</select></label>
  ${msel('status','Status geral',o.status)}${msel('trecho','Trecho final',o.trecho)}${msel('prio','Prioridade execução',o.prio)}${msel('prazo','Prazo da poda',o.prazo)}
  ${msel('polo','Polo',o.polo)}${msel('mun','Município',o.mun)}${msel('conj','Conjunto',o.conj)}${msel('alim','Alimentador',o.alim)}
  <label class="ppmt-campo"><span>Chave</span><input type="search" data-f="chave" value="${esc(F.chave||'')}" placeholder="Ex.: RBR5065"></label>
  <label class="ppmt-campo"><span>Perímetro, bairro, logradouro</span><input type="search" data-f="end" value="${esc(F.end||'')}"></label>
  ${msel('acao','Ação (plano do BI)',o.acao)}${msel('lista','Lista do BI',o.lista)}${msel('sit','Criar OS de inspeção',o.sit)}${msel('frente','Frente',o.frente)}${msel('tipo','Tipo de poda (LV/LM)',o.tipo)}
  <button type="button" class="quiet" data-limpar>Limpar filtros</button></div>`;}
 function ligaFiltros(el,redesenha){
  el.querySelectorAll('[data-f]').forEach(i=>{const k=i.dataset.f;let t;i.addEventListener(i.tagName==='SELECT'?'change':'input',()=>{clearTimeout(t);t=setTimeout(()=>{F[k]=i.value;grava(KEY_F,F);redesenha();},i.tagName==='SELECT'?0:350);});});
  el.querySelectorAll('.ppmt-msel').forEach(d=>{const k=d.dataset.k,aplica=()=>{F[k]=[...d.querySelectorAll('.ppmt-lista input:checked')].map(x=>x.value);grava(KEY_F,F);};
   d.addEventListener('change',e=>{if(e.target.matches('.ppmt-lista input'))aplica();});
   d.querySelectorAll('[data-ms]').forEach(b=>b.onclick=()=>{d.querySelectorAll('.ppmt-lista label:not([hidden]) input').forEach(x=>x.checked=b.dataset.ms==='todos');aplica();});
   d.querySelector('.ppmt-busca')?.addEventListener('input',e=>{const q=semAc(e.target.value);d.querySelectorAll('.ppmt-lista label').forEach(l=>l.hidden=!!q&&!semAc(l.textContent).includes(q));});
   d.addEventListener('toggle',()=>{if(!d.open)redesenha();});});
  el.querySelector('[data-limpar]')?.addEventListener('click',()=>{F={...PADRAO,ciclo:F.ciclo};grava(KEY_F,F);redesenha();});
 }
 // ---------- Números ----------
 function totais(ks,podas){
  const t={chaves:ks.length,insp:0,ab:0,criar:0,postes:0,postesI:0,osP:0,osE:0,qP:0,qE:0,backlog:0};
  for(const k of ks){t.postes+=k.postes||0;if(k.insp){t.insp++;t.postesI+=k.postes||0;}else if(k.inspAberta)t.ab++;else t.criar++;}
  for(const o of podas){if(o.st==='P'){t.osP++;t.qP+=o.q;if(o.backlog)t.backlog+=o.q;}else{t.osE++;t.qE+=o.q;}}
  t.avI=t.chaves?t.insp/t.chaves:null;t.avE=t.postes?t.postesI/t.postes:null;t.avP=t.qP+t.qE?t.qE/(t.qP+t.qE):null;t.avOS=t.osP+t.osE?t.osE/(t.osP+t.osE):null;
  return t;
 }
 function agrupa(ks,podas,chaveDe){
  const g=new Map(),podaPorChave=new Map();for(const o of podas){const l=podaPorChave.get(o.c)||[];l.push(o);podaPorChave.set(o.c,l);}
  for(const k of ks){const id=chaveDe(k)||'—';let a=g.get(id);if(!a){a={id,ks:[],ps:[]};g.set(id,a);}a.ks.push(k);a.ps.push(...(podaPorChave.get(k.c)||[]));}
  return [...g.values()].map(a=>({id:a.id,...totais(a.ks,a.ps),ks:a.ks,ps:a.ps}));
 }
 const barra=v=>v==null?'—':`<span class="bi-progress" style="--p:${Math.max(0,Math.min(100,v*100)).toFixed(1)}%"><i></i><b>${pct(v)}</b></span>`;
 // ---------- Telas ----------
 function painelPrazo(podas){
  const pend=podas.filter(o=>o.st==='P'),faixas=['Urgente (< 30 dias)','Dentro do Prazo','Fora do Prazo'],tot=pend.reduce((s,o)=>s+o.q,0);
  const linhas=faixas.map(f=>{const l=pend.filter(o=>o.prazo===f);return {f,os:l.length,q:l.reduce((s,o)=>s+o.q,0)};});
  return `<div class="table-wrap"><table><thead><tr><th>Prazo da poda</th><th class="num">OS pendentes</th><th class="num">Poda pendente (árvores)</th><th>% das árvores pendentes</th></tr></thead><tbody>${linhas.map(x=>`<tr data-prazo="${esc(x.f)}" class="clic"><td>${esc(x.f)}</td><td class="num">${num(x.os)}</td><td class="num">${num(x.q)}</td><td>${barra(tot?x.q/tot:null)}</td></tr>`).join('')}<tr><th>Total</th><th class="num">${num(pend.length)}</th><th class="num">${num(tot)}</th><th>${tot?'100%':'—'}</th></tr></tbody></table></div><p class="nota">Prazo = 6 meses após a criação da OS pendente (regra do BI quando não há crescimento medido pelo VERA). As executadas não entram nesta tabela: o total fecha com o cartão de poda pendente.</p>`;
 }
 function matriz(ks,podas){
  const conjs=agrupa(ks,podas,k=>k.conj).sort((a,b)=>b.qP-a.qP||a.id.localeCompare(b.id,'pt-BR'));
  const cols=t=>`<td class="num">${num(t.chaves)}</td><td class="num">${num(t.insp)}</td><td>${barra(t.avI)}</td><td class="num">${num(t.postes)}</td><td>${barra(t.avE)}</td><td>${barra(t.avOS)}</td><td>${barra(t.avP)}</td><td class="num">${num(t.osP)}</td><td class="num">${num(t.osE)}</td><td class="num">${num(t.qP)}</td><td class="num">${num(t.qE)}</td>`;
  let h='';
  for(const c of conjs){const ab=abertos.has('c|'+c.id);h+=`<tr class="ppmt-n1 clic" data-abre="c|${esc(c.id)}"><td>${ab?'▾':'▸'} ${esc(c.id)}</td>${cols(c)}<td></td></tr>`;
   if(!ab)continue;
   for(const a of agrupa(c.ks,c.ps,k=>k.alim).sort((x,y)=>y.qP-x.qP||x.id.localeCompare(y.id))){const ab2=abertos.has('a|'+c.id+'|'+a.id);h+=`<tr class="ppmt-n2 clic" data-abre="a|${esc(c.id)}|${esc(a.id)}"><td>${ab2?'▾':'▸'} ${esc(a.id)}</td>${cols(a)}<td></td></tr>`;
    if(!ab2)continue;
    for(const k of a.ks.slice().sort((x,y)=>(y.podaPend-x.podaPend)||(x.ordem-y.ordem))){const t=totais([k],a.ps.filter(o=>o.c===k.c));h+=`<tr class="ppmt-n3 clic" data-chave="${esc(k.c)}"><td>${esc(k.c)} <small>T${esc(k.t||'?')}</small></td>${cols(t)}<td>${esc(k.sitInsp)}${k.insp?' · '+dBR(k.insp):k.inspAberta?' · '+esc(k.inspAberta.os):''}</td></tr>`;}
   }}
  const t=totais(ks,podas);
  return `<div class="table-wrap ppmt-matriz"><table><thead><tr><th>Conjunto › alimentador › chave</th><th class="num">Chaves</th><th class="num">Chaves insp.</th><th>Avanço inspeção</th><th class="num">Postes</th><th>Insp. por estrutura</th><th>Execução OS</th><th>Avanço poda</th><th class="num">OS poda pend.</th><th class="num">OS poda exec.</th><th class="num">Poda pend.</th><th class="num">Poda exec.</th><th>Situação da inspeção</th></tr></thead><tbody>${h}<tr class="ppmt-total"><th>Total</th>${cols(t)}<th></th></tr></tbody></table></div>`;
 }
 function detalheChave(r,c){
  const k=r.chaves.find(x=>x.c===c);if(!k)return;const os=r.podas.filter(o=>o.c===c).sort((a,b)=>(a.st>b.st?-1:1)||String(b.te||b.cr).localeCompare(String(a.te||a.cr)));
  const insp=dados.os.filter(o=>o.k==='I'&&o.c===c).sort((a,b)=>String(b.te||b.cr).localeCompare(String(a.te||a.cr))).slice(0,8);
  C.abre('CHAVE T'+(k.t||'?')+' · ORDEM '+k.ordem,c,`<p><b>${esc(k.polo||'—')}</b> · ${esc(k.conj||'—')} · ${esc(k.alim||'—')} · ${esc(k.mun||'')} ${esc(k.bairro||'')}</p>
   <p><b>Inspeção no ciclo:</b> ${esc(k.sitInsp)}${k.insp?' em '+dBR(k.insp)+' ('+esc(k.inspOS)+')':''}${k.inspAberta?' · OS aberta '+esc(k.inspAberta.os)+' criada em '+dBR(k.inspAberta.cr)+' ('+esc(k.inspAberta.stt)+')':''}</p>
   <p><b>Prioridade:</b> ordem ${num(k.ordem)}${k.rank?' · posição '+num(k.rank)+' na planilha de abertura':''}${k.score!=null?' · nota '+num(k.score,1):''}${k.frente?' · '+esc(k.frente):''}${k.prioBI!=null?' · prioridade BI '+esc(k.prioBI):''} · ${num(k.postes||0)} postes · ${num(k.cliJus||k.cli||0)} clientes</p>
   ${k.alertas?.length?`<p class="alerta">${k.alertas.map(esc).join(' · ')}</p>`:''}
   <h4>OS de poda (pendentes e executadas no ciclo)</h4><div class="table-wrap"><table><thead><tr><th>OS</th><th>Situação</th><th>Criada</th><th>Executada</th><th class="num">Árvores</th><th>Tipo</th><th>Prazo</th><th>Equipe</th></tr></thead><tbody>${os.map(o=>`<tr><td>${esc(o.os)}</td><td>${esc(o.st==='E'?'Executada':o.stt)}</td><td>${dBR(o.cr)}</td><td>${dBR(o.te)}</td><td class="num">${num(o.q)}</td><td>${esc(tipoPoda(o))}</td><td>${esc(o.prazo||'')}</td><td>${esc(o.eq||'')}</td></tr>`).join('')||'<tr><td colspan="8">Sem OS de poda no recorte.</td></tr>'}</tbody></table></div>
   <h4>Últimas OS de inspeção</h4><div class="table-wrap"><table><thead><tr><th>OS</th><th>Esquema</th><th>Situação</th><th>Criada</th><th>Executada</th></tr></thead><tbody>${insp.map(o=>`<tr><td>${esc(o.os)}</td><td>${esc(o.esq)}</td><td>${esc(o.st==='E'?'Executada':o.stt)}</td><td>${dBR(o.cr)}</td><td>${dBR(o.te)}</td></tr>`).join('')||'<tr><td colspan="5">Nenhuma.</td></tr>'}</tbody></table></div>`);
 }
 function desenhaMapa(ks,podas){
  const el=$('ppmtMapa');if(!el||!window.L)return;if(mapa){mapa.remove();mapa=null;}
  mapa=L.map(el,{preferCanvas:true}).setView([-9.9,-68.5],7);
  const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:17,maxZoom:20,attribution:'Esri'}),osm=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(mapa);
  const cor={Inspecionada:'#2e7d32','OS de inspeção aberta':'#f9a825','Criar OS':'#c62828'},corP={'Fora do Prazo':'#b71c1c','Urgente (< 30 dias)':'#ef6c00','Dentro do Prazo':'#1565c0'};
  const gC=L.layerGroup(),gP=L.layerGroup(),pts=[];
  for(const k of ks){if(k.lat==null||k.lon==null)continue;pts.push([k.lat,k.lon]);L.circleMarker([k.lat,k.lon],{radius:5,color:'#fff',weight:1,fillColor:cor[k.sitInsp]||'#777',fillOpacity:.9}).bindPopup(`<b>${esc(k.c)}</b> · T${esc(k.t||'?')}<br>${esc(k.sitInsp)}${k.insp?' em '+dBR(k.insp):''}<br>Ordem ${num(k.ordem)} · poda pendente ${num(k.podaPend)} árv.`).addTo(gC);}
  for(const o of podas){if(o.st!=='P'||o.lat==null)continue;L.circleMarker([o.lat,o.lon],{radius:4,color:corP[o.prazo]||'#555',weight:2,fillOpacity:.25}).bindPopup(`<b>${esc(o.os)}</b><br>Chave ${esc(o.c)} · ${num(o.q)} árvore(s)<br>${esc(o.prazo)} · criada ${dBR(o.cr)}`).addTo(gP);}
  gC.addTo(mapa);gP.addTo(mapa);L.control.layers({'Mapa':osm,'Satélite':sat},{'Chaves (situação da inspeção)':gC,'OS de poda pendentes (prazo)':gP}).addTo(mapa);
  if(pts.length)mapa.fitBounds(pts,{maxZoom:14,padding:[20,20]});
 }
 // ---------- Exportações e fila da programação ----------
 function csv(nome,cab,linhas){const s=v=>{v=v==null?'':typeof v==='number'?String(v).replace('.',','):String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+[cab.join(';'),...linhas.map(l=>l.map(s).join(';'))].join('\r\n')],{type:'text/csv'}));a.download=nome+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
 function exportaSGM(ks,ciclo){
  const alvo=ks.filter(k=>k.sitInsp==='Criar OS').sort((a,b)=>a.ordem-b.ordem);
  csv('abrir-os-inspecao-sgm-'+hojeISO(),['Ordem','Chave','ID (SGM)','Alimentador','Conjunto','Polo','Município','Trecho','Postes','Tipo de inspeção','Frente','Prioridade (planilha)','Nota','Poda pendente (árvores)','Observação para a OS','Alerta'],
   alvo.map(k=>[k.ordem,k.c,k.id||'',k.alim||'',k.conj||'',k.polo||'',k.mun||'',k.t?'T'+k.t:'',k.postes||'',k.tipoInsp||(k.podaPend?'MINUCIOSA':'PATRULHAMENTO'),k.frente||'',k.rank||'',k.score??'',k.podaPend||0,'PLANO DE INSPEÇÃO VISUAL + PATRULHAMENTO PODA - '+ciclo.nome.toUpperCase(),k.id?'':'Sem ID do SGM: localizar a chave pelo nome']));
  return alvo.length;
 }
 const fila=()=>ler(KEY_FILA,[]),salvaFila=l=>grava(KEY_FILA,l.slice(0,2000));
 function enviaFila(itens){const l=fila(),vistos=new Set(l.map(x=>x.tipo+'|'+(x.os||x.chave)));let n=0;for(const x of itens){const id=x.tipo+'|'+(x.os||x.chave);if(vistos.has(id))continue;vistos.add(id);l.push({...x,em:hojeISO()});n++;}salvaFila(l);return n;}
 function painelFila(){const l=fila();return `<div class="ppmt-fila"><div class="acoes"><span>${num(l.length)} item(ns) na fila deste computador</span>${l.length?'<button type="button" data-fila-csv>Exportar fila (CSV)</button> <button type="button" data-fila-limpa class="quiet">Esvaziar fila</button>':''}</div>${l.length?`<div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Chave</th><th>OS</th><th>Polo</th><th>Conjunto</th><th>Alimentador</th><th class="num">Ordem</th><th class="num">Árvores</th><th>Observação</th><th>Enviado em</th></tr></thead><tbody>${l.slice(0,200).map(x=>`<tr><td>${esc(x.tipo)}</td><td>${esc(x.chave)}</td><td>${esc(x.os||'')}</td><td>${esc(x.polo||'')}</td><td>${esc(x.conj||'')}</td><td>${esc(x.alim||'')}</td><td class="num">${num(x.ordem||0)}</td><td class="num">${num(x.arvores||0)}</td><td>${esc(x.obs||'')}</td><td>${dBR(x.em)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="nota">Use "Enviar para a programação" na lista de inspeção ou na carteira de poda. Inspeção e poda da mesma chave entram juntas para sair na mesma rota.</p>'}</div>`;}
 function ligaFila(el,redesenha){el.querySelector('[data-fila-csv]')?.addEventListener('click',()=>{const l=fila();csv('fila-programacao-'+hojeISO(),['Tipo','Chave','OS','Polo','Conjunto','Alimentador','Ordem','Árvores','Observação','Enviado em'],l.map(x=>[x.tipo,x.chave,x.os||'',x.polo||'',x.conj||'',x.alim||'',x.ordem||'',x.arvores||'',x.obs||'',x.em]));});el.querySelector('[data-fila-limpa]')?.addEventListener('click',()=>{if(confirm('Esvaziar a fila de programação deste computador?')){salvaFila([]);redesenha();}});}
 C.filaProgramacaoHTML=painelFila;C.filaProgramacaoLiga=ligaFila;
 // ---------- Atualização pelos arquivos ----------
 function painelAtualizar(){
  return `<details class="panel ppmt-atualiza" ${dados?'':'open'}><summary><b>Atualizar a base com os arquivos do SGM</b> <span class="nota">${meta?.updatedAt?'Última atualização: '+new Date(meta.updatedAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'Ainda não enviada'}</span></summary>
  <p class="nota">Escolha de uma vez, na pasta das Atualizações Diárias (servidor ou cópia do SIGORA): <b>SGM OS.txt</b>, <b>SGM OS EXEC.txt</b>, <b>MO ABERTA.txt</b> e <b>MO EXECUTADA.txt</b> (pode incluir MO EXECUTADA 2.txt). Na primeira vez inclua também a <b>base de chaves</b> (chaves-plano-poda-mt.json). O navegador lê os arquivos, separa só a poda MT e a inspeção MT das chaves do plano e envia a base resumida. Os arquivos não saem do computador.</p>
  <input type="file" id="ppmtArquivos" multiple accept=".txt,.json,.csv"> <button type="button" id="ppmtEnviar">Processar e publicar</button> <span id="ppmtStatus" role="status"></span></details>`;
 }
 function ligaAtualizar(redesenha){
  $('ppmtEnviar')?.addEventListener('click',async()=>{
   const st=$('ppmtStatus'),fs=[...($('ppmtArquivos')?.files||[])],acha=re=>fs.find(f=>re.test(f.name));
   const fOS=acha(/^sgm os\.txt$/i),fEx=acha(/^sgm os exec\.txt$/i),fMA=acha(/^mo aberta\.txt$/i),fME=fs.filter(f=>/^mo executada( 2)?\.txt$/i.test(f.name)),fBase=acha(/\.json$/i);
   const falta=[!fOS&&'SGM OS.txt',!fEx&&'SGM OS EXEC.txt',!fMA&&'MO ABERTA.txt',!fME.length&&'MO EXECUTADA.txt',!fBase&&!dados&&'base de chaves (.json)'].filter(Boolean);
   if(falta.length){st.textContent='Faltam: '+falta.join(', ')+'.';return;}
   try{
    st.textContent='Lendo arquivos…';
    const base=fBase?JSON.parse(await fBase.text()):dados;
    if(fBase&&base.tipo!=='arbora-plano-poda-mt-chaves')throw new Error('O .json escolhido não é a base de chaves do plano.');
    const [a,b,c,...d]=await Promise.all([fOS.text(),fEx.text(),fMA.text(),...fME.map(f=>f.text())]);
    st.textContent='Calculando…';await new Promise(r=>setTimeout(r,30));
    const nomes=Object.fromEntries([fOS,fEx,fMA,...fME,fBase].filter(Boolean).map(f=>[f.name,new Date(f.lastModified).toISOString()]));
    const novo=P.montar({base,sgmOS:a,sgmExec:b,moAberta:c,moExec:d,nomes,hoje:hojeISO()});
    await envia(novo,{arquivos:nomes,contagem:novo.contagem,chaves:novo.chaves.length},m=>st.textContent=m);
    st.textContent='Publicado: '+num(novo.os.length)+' OS de poda e inspeção em '+num(novo.chaves.length)+' chaves.';
    dados=null;memo=null;await carrega(true);redesenha();
   }catch(e){console.error(e);st.textContent='Não foi possível: '+(e.message||e);}
  });
 }
 // ---------- Regras e ciclo ----------
 function painelRegras(){const cs=ciclos();return `<details class="panel"><summary><b>Ciclos e regras do plano</b></summary>
  <div class="table-wrap"><table><thead><tr><th>Ciclo</th><th>Início (executadas)</th><th>Fim</th><th>Marco da inspeção</th></tr></thead><tbody>${cs.map((c,i)=>`<tr><td>${esc(c.nome)}</td>${['inicio','fim','marco'].map(n=>`<td><input type="date" data-prem="ppmt.c${i+1}.${n}" value="${esc(c[n])}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="acoes"><label>Incluir OS de MC (manutenção corretiva de poda) <select data-prem="ppmt.incluirMC"><option value="não">Não (igual ao BI: "sem MC")</option><option value="sim" ${incluirMC()?'selected':''}>Sim</option></select></label> <label>Alerta de OS de inspeção aberta há mais de <input type="number" min="1" data-prem="ppmt.diasAlertaOS" value="${diasAlerta()}" style="width:70px"> dias</label> <button type="button" id="ppmtSalvaRegras">Salvar para todos</button> <span id="ppmtRegrasMsg" role="status"></span></div>
  <ul class="nota">
   <li><b>OS executada</b> é a com status EXECUTADA; qualquer outro status é <b>pendente</b>. Pendente entra toda, de qualquer data de criação (nenhuma OS nova some); a criada antes do início do ciclo aparece como carteira herdada.</li>
   <li><b>Árvores da OS</b>: mão de obra procurada pela OS primária; se não achar, pela secundária; sem mão de obra a OS de poda vale 1 árvore. MO aberta limitada a 10 por linha viva e 10 por linha morta; MO executada na escala do BI.</li>
   <li><b>Só poda MT</b>: esquemas de poda de árvore MT (sem BT, sem limpeza de faixa). Executada conta no ciclo pela data de término.</li>
   <li><b>Inspeção</b>: OS de inspeção da área MT executada a partir do marco do ciclo (ou data da planilha de última inspeção manual, se for depois do marco). Sem isso: OS de inspeção aberta, ou <b>Criar OS</b>.</li>
   <li><b>Avanços em paralelo</b>: inspeção (chaves e postes), execução das OS e poda (árvores) são mostrados lado a lado; um não multiplica o outro. Chave inspecionada sem poda conta como poda concluída.</li>
   <li><b>Ordem de inspeção</b>: todas as T1/T2 primeiro, na ordem de prioridade da planilha "Abrir OS Inspeção 2027" (nota com IPD, DEC projetado, clientes, reincidência); as T1/T2 que faltavam na planilha entram depois, por clientes e postes. T3 só depois das T1/T2.</li>
   <li><b>Ordem da poda pendente</b>: fora do prazo → urgente → dentro do prazo; depois T1 antes de T2; prioridade da OS (urgente, alta, média); clientes da chave; OS mais antiga.</li>
  </ul></details>`;}
 function ligaRegras(redesenha){$('ppmtSalvaRegras')?.addEventListener('click',async()=>{const m=$('ppmtRegrasMsg'),p={};document.querySelectorAll('[data-prem^="ppmt."]').forEach(i=>{p[i.dataset.prem]=i.value===''?null:i.value;});try{await C.apiPost('/api/central/premissas',{premissas:p});await C.premCarrega?.();memo=null;m.textContent='Salvo.';redesenha();}catch(e){m.textContent='Não salvou: '+e.message;}});}
 // ---------- Render ----------
 function render(el){
  const redesenha=()=>render(el);
  const abas=/central\.html/.test(location.pathname)?`<div class="bi-tabs"><button type="button" class="active">Plano de Poda MT</button><button type="button" data-ir="#podaequipe">Parque VERA e equipe de poda</button></div>`:'';
  if(!dados){el.innerHTML=abas+(erro?`<div class="alerta">${esc(erro)}</div>`:carregando?'<p>Carregando a base do plano…</p>':'<div class="alerta">A base do Plano de Poda MT ainda não foi enviada. Use o quadro abaixo.</div>')+painelAtualizar();ligaAbas(el);ligaAtualizar(redesenha);if(!meta&&!carregando)carrega().then(()=>{if(el.isConnected)redesenha();});return;}
  const r=calc(),{ks,podas}=recorte(r),t=totais(ks,podas),cic=r.ciclo;
  const porPolo=agrupa(ks,podas,k=>k.polo).sort((a,b)=>a.id.localeCompare(b.id));
  const alertas=new Map();for(const k of ks)for(const a of k.alertas||[]){const key=a.replace(/ há \d+ dias/,' há mais de '+diasAlerta()+' dias');alertas.set(key,(alertas.get(key)||0)+1);}
  const listaInsp=ks.slice().sort((a,b)=>a.ordem-b.ordem),pend=podas.filter(o=>o.st==='P').sort((a,b)=>a.ordem-b.ordem);
  el.innerHTML=abas+`<p class="nota">Base de ${esc(new Date(dados.geradoEm).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}))} · ${esc(cic.nome)}: executadas de ${dBR(cic.inicio)} a ${dBR(cic.fim)}, inspeção a partir de ${dBR(cic.marco)}${incluirMC()?' · com MC':' · sem MC'}.</p>`
   +barraFiltros(r)
   +C.kpis([
     ['OS de poda pendentes',num(t.osP),num(t.qP)+' árvores'],
     ['Poda pendente',num(t.qP)+' árv.',t.backlog?num(t.backlog)+' herdadas de antes do ciclo':'todas do ciclo'],
     ['OS de poda executadas',num(t.osE),'no '+cic.nome],
     ['Poda executada',num(t.qE)+' árv.','avanço da poda '+pct(t.avP)],
     ['Inspeção no ciclo',pct(t.avI),num(t.insp)+' de '+num(t.chaves)+' chaves · '+pct(t.avE)+' dos postes'],
     ['Criar OS de inspeção',num(t.criar),num(t.ab)+' com OS de inspeção aberta']])
   +`<div class="duas">${C.painel('Avanço por polo','INSPEÇÃO E PODA LADO A LADO','ppmtPolo')}${C.painel('Estruturas por polo','TOTAL, INSPECIONADAS E PENDENTES','ppmtEstr')}</div>`
   +`<div class="duas">${C.painel('Aderência ao prazo da poda','PODA PENDENTE POR PRAZO','ppmtPrazo')}${C.painel('Avanço global','RECORTE ATUAL','ppmtGlobal')}</div>`
   +`<article class="panel"><div class="panel-head"><div><span class="eyebrow">CHAVES PELA SITUAÇÃO DA INSPEÇÃO E OS DE PODA PELO PRAZO</span><h3>Mapa do plano</h3></div><span class="nota">Verde inspecionada · amarelo OS aberta · vermelho criar OS. Anel: OS de poda pendente (vermelho fora do prazo, laranja urgente, azul no prazo).</span></div><div id="ppmtMapa" style="height:460px;border-radius:8px"></div></article>`
   +C.painel('Conjunto, alimentador e chave','CLIQUE PARA ABRIR O CONJUNTO E O ALIMENTADOR; NA CHAVE, VÊ AS OS','ppmtMatriz')
   +`<article class="panel"><div class="panel-head"><div><span class="eyebrow">TODAS AS T1/T2 DO RECORTE, NA ORDEM DE PRIORIDADE</span><h3>Inspeção: criar OS, acompanhar e programar</h3></div><div class="acoes"><button type="button" id="ppmtSGM">Exportar "Criar OS" para o SGM</button><button type="button" id="ppmtFilaInsp">Enviar para a programação</button></div></div><div class="ppmt-alertas">${[...alertas].sort((a,b)=>b[1]-a[1]).map(([a,n])=>`<button type="button" class="ppmt-alerta ${F.alerta&&a.startsWith(F.alerta)?'ativo':''}" data-alerta="${esc(a.replace(/ há mais de .*/,''))}">${esc(a)} <b>${num(n)}</b></button>`).join('')||'<span class="nota">Sem alertas no recorte.</span>'}${F.alerta?'<button type="button" class="quiet" data-alerta="">Tirar filtro de alerta</button>':''}</div><div id="ppmtInsp"></div><p class="nota">"Enviar para a programação" leva as chaves sem inspeção no ciclo (e as OS de poda pendentes delas) para a fila da tela Programação e mapa, para inspeção e poda saírem juntas na mesma rota. A exportação para o SGM traz só as chaves "Criar OS", com o ID do equipamento quando existe.</p></article>`
   +`<article class="panel"><div class="panel-head"><div><span class="eyebrow">OS DE PODA MT PENDENTES NA ORDEM DE ATAQUE</span><h3>Carteira de poda</h3></div><button type="button" id="ppmtFilaPoda">Enviar para a programação</button></div><div id="ppmtPoda"></div></article>`
   +`<article class="panel"><div class="panel-head"><div><span class="eyebrow">VAI PARA A TELA PROGRAMAÇÃO E MAPA</span><h3>Fila para a programação</h3></div></div>${painelFila()}</article>`
   +painelRegras()+painelAtualizar();
  ligaAbas(el);ligaFiltros(el,redesenha);ligaAtualizar(redesenha);ligaRegras(redesenha);ligaFila(el,redesenha);
  const polos=porPolo.map(p=>p.id);
  C.colunas($('ppmtPolo'),polos,[{nome:'Inspeção (chaves)',cor:C.COR.s1,v:porPolo.map(p=>p.avI)},{nome:'Inspeção (postes)',cor:C.COR.s4,v:porPolo.map(p=>p.avE)},{nome:'Execução das OS de poda',cor:C.COR.s2,v:porPolo.map(p=>p.avOS)},{nome:'Poda (árvores)',cor:C.COR.s3,v:porPolo.map(p=>p.avP)}],{h:250,f:v=>pct(v),titulo:'Avanço por polo'});
  C.colunas($('ppmtEstr'),polos,[{nome:'Total',cor:'#222',v:porPolo.map(p=>p.postes)},{nome:'Inspecionadas',cor:C.COR.s3,v:porPolo.map(p=>p.postesI)},{nome:'Pendentes',cor:C.COR.s1,v:porPolo.map(p=>p.postes-p.postesI)}],{h:250,titulo:'Estruturas por polo'});
  $('ppmtPrazo').innerHTML=painelPrazo(podas);
  $('ppmtGlobal').innerHTML=`<div class="table-wrap"><table><tbody><tr><td>Inspeção (chaves)</td><td>${barra(t.avI)}</td></tr><tr><td>Inspeção (postes)</td><td>${barra(t.avE)}</td></tr><tr><td>Execução das OS de poda</td><td>${barra(t.avOS)}</td></tr><tr><td>Poda (árvores)</td><td>${barra(t.avP)}</td></tr></tbody></table></div><div class="table-wrap"><table><thead><tr><th>Polo</th><th class="num">Postes</th><th class="num">Postes insp.</th><th>Avanço por estruturas</th></tr></thead><tbody>${porPolo.map(p=>`<tr><td>${esc(p.id)}</td><td class="num">${num(p.postes)}</td><td class="num">${num(p.postesI)}</td><td>${barra(p.avE)}</td></tr>`).join('')}<tr><th>Total</th><th class="num">${num(t.postes)}</th><th class="num">${num(t.postesI)}</th><th>${barra(t.avE)}</th></tr></tbody></table></div>`;
  $('ppmtPrazo').querySelectorAll('[data-prazo]').forEach(tr=>tr.onclick=()=>{F.prazo=[tr.dataset.prazo];grava(KEY_F,F);redesenha();});
  $('ppmtMatriz').innerHTML=matriz(ks,podas);
  const ligaMatriz=()=>{$('ppmtMatriz').querySelectorAll('[data-abre]').forEach(tr=>tr.onclick=()=>{const id=tr.dataset.abre;abertos.has(id)?abertos.delete(id):abertos.add(id);$('ppmtMatriz').innerHTML=matriz(ks,podas);ligaMatriz();});$('ppmtMatriz').querySelectorAll('[data-chave]').forEach(tr=>tr.onclick=()=>detalheChave(r,tr.dataset.chave));};ligaMatriz();
  C.tabela($('ppmtInsp'),[{t:'Ordem',k:'ordem',n:1,f:v=>num(v)},{t:'Chave',k:'c'},{t:'Trecho',k:r=>r.t?'T'+r.t:''},{t:'Polo',k:'polo'},{t:'Conjunto',k:'conj'},{t:'Alimentador',k:'alim'},{t:'Postes',k:'postes',n:1,f:v=>num(v||0)},{t:'Nota',k:'score',n:1,f:v=>v==null?'—':num(v,1)},{t:'Frente',k:'frente'},{t:'Tipo de inspeção',k:'tipoInsp'},{t:'Situação',k:'sitInsp'},{t:'Inspecionada em',k:r=>r.insp?dBR(r.insp):''},{t:'OS de inspeção aberta',k:r=>r.inspAberta?r.inspAberta.os+' ('+r.inspAberta.stt+', '+num(r.diasOSInsp??0)+' dias)':''},{t:'Poda pendente (árv.)',k:'podaPend',n:1,f:v=>num(v||0)},{t:'OS poda pend.',k:'osPend',n:1,f:v=>num(v||0)},{t:'Alertas',k:r=>(r.alertas||[]).join(' · ')},{t:'ID SGM',k:'id'},{t:'Lista do BI',k:r=>r.lista?'Sim':'Não'}],listaInsp,{ord:0,dir:1,pagina:40,csv:'inspecao-plano-poda-mt',clique:k=>detalheChave(r,k.c)});
  C.tabela($('ppmtPoda'),[{t:'Ordem',k:'ordem',n:1,f:v=>num(v)},{t:'OS',k:'os'},{t:'Chave',k:'c'},{t:'Trecho',k:o=>o.t?'T'+o.t:''},{t:'Polo',k:o=>r.chaves.find(k=>k.c===o.c)?.polo||''},{t:'Prazo',k:'prazo'},{t:'Prioridade da OS',k:'pri'},{t:'Criada em',k:o=>dBR(o.cr)},{t:'Árvores',k:'q',n:1,f:v=>num(v)},{t:'Tipo',k:o=>tipoPoda(o)},{t:'Situação SGM',k:'stt'},{t:'Equipe programada',k:'eq'},{t:'Programada para',k:o=>dBR(o.pg)},{t:'Inspeção da chave',k:o=>r.chaves.find(k=>k.c===o.c)?.sitInsp||''},{t:'MO por',k:o=>({P:'OS primária',S:'OS secundária','-':'sem MO'}[o.mo]||'')},{t:'Herdada',k:o=>o.backlog?'Sim':''}],pend,{ord:0,dir:1,pagina:40,csv:'carteira-poda-mt',clique:o=>detalheChave(r,o.c)});
  $('ppmtSGM').onclick=()=>{const n=exportaSGM(ks,cic);if(!n)alert('Nenhuma chave "Criar OS" no recorte.');};
  $('ppmtFilaInsp').onclick=()=>{const it=[];for(const k of listaInsp.filter(k=>!k.insp)){it.push({tipo:'Inspeção',chave:k.c,polo:k.polo,conj:k.conj,alim:k.alim,ordem:k.ordem,arvores:k.podaPend,obs:k.sitInsp+(k.inspAberta?' '+k.inspAberta.os:'')});for(const o of pend.filter(o=>o.c===k.c))it.push({tipo:'Poda',chave:k.c,os:o.os,polo:k.polo,conj:k.conj,alim:k.alim,ordem:o.ordem,arvores:o.q,obs:'Junto com a inspeção · '+(o.prazo||'')});}const n=enviaFila(it);alert(num(n)+' item(ns) novos na fila da programação.');redesenha();};
  $('ppmtFilaPoda').onclick=()=>{const n=enviaFila(pend.map(o=>{const k=r.chaves.find(x=>x.c===o.c)||{};return {tipo:'Poda',chave:o.c,os:o.os,polo:k.polo,conj:k.conj,alim:k.alim,ordem:o.ordem,arvores:o.q,obs:(o.prazo||'')+(k.insp?'':' · chave sem inspeção no ciclo')};}));alert(num(n)+' OS novas na fila da programação.');redesenha();};
  el.querySelectorAll('[data-alerta]').forEach(b=>b.onclick=()=>{F.alerta=b.dataset.alerta;grava(KEY_F,F);redesenha();});
  setTimeout(()=>desenhaMapa(ks,podas),30);
 }
 function ligaAbas(el){el.querySelectorAll('[data-ir]').forEach(b=>b.onclick=()=>{location.hash=b.dataset.ir;});}
 V.poda={mod:'plano',eyebrow:'PODA MT · INSPEÇÃO E EXECUÇÃO DO CICLO',titulo:'Árvores e equipe de poda',precisa:[],filtros:[],render(_F,el){if(!dados&&!carregando&&!erro){el.innerHTML='<p>Carregando a base do plano…</p>';carrega().then(()=>{if(el.isConnected&&(location.hash==='#poda'||!/central\.html/.test(location.pathname)))render(el);});return;}render(el);}};
 // A tela de programação mostra a fila enviada pelo plano.
 const prog=V.programacao;
 if(prog)V.programacao={...prog,render(F2,el){prog.render(F2,el);const box=document.createElement('article');box.className='panel';box.innerHTML='<div class="panel-head"><div><span class="eyebrow">ENVIADO PELO PLANO DE PODA MT</span><h3>Fila para programar</h3></div><a href="#poda" class="button-link">Abrir o plano ↗</a></div>'+painelFila();el.prepend(box);ligaFila(box,()=>V.programacao.render(F2,el));}};
 // Fecha a lista de opções ao clicar fora (aplica o filtro ao fechar).
 document.addEventListener('click',e=>{document.querySelectorAll('.ppmt-msel[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;});});
 // Estilos próprios (escopo .ppmt-*).
 const css=document.createElement('style');css.textContent=`.ppmt-filtros{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end;padding:12px;background:var(--panel);border:1px solid var(--line);border-radius:10px;margin:0 0 16px}.ppmt-campo{display:block;min-width:0;margin:0}.ppmt-campo>span{display:block;font-size:10px;font-weight:650;color:var(--muted)}.ppmt-campo input,.ppmt-campo select{width:100%;min-height:34px;margin-top:4px}.ppmt-msel{position:relative;margin-top:4px}.ppmt-msel>summary{list-style:none;cursor:pointer;min-height:34px;padding:7px 9px;border:1px solid var(--line);border-radius:7px;background:var(--soft);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ppmt-pop{position:absolute;z-index:950;top:calc(100% + 4px);left:0;width:min(300px,80vw);background:var(--panel);border:1px solid var(--line);border-radius:9px;padding:8px;box-shadow:0 10px 30px rgba(0,0,0,.25)}.ppmt-lista{max-height:250px;overflow:auto}.ppmt-lista label{display:flex;align-items:center;gap:7px;padding:5px 4px;font-size:12px}.ppmt-lista input{width:auto;margin:0}.ppmt-lista label[hidden]{display:none}.ppmt-acoes{display:flex;gap:6px;margin:6px 0}.ppmt-acoes button{min-height:28px;padding:3px 8px;font-size:11px}.ppmt-busca{width:100%;min-height:30px}.ppmt-matriz .ppmt-n1 td:first-child{font-weight:650}.ppmt-matriz .ppmt-n2 td:first-child{padding-left:22px}.ppmt-matriz .ppmt-n3 td:first-child{padding-left:44px}.ppmt-matriz tr.clic{cursor:pointer}.ppmt-total th{border-top:2px solid var(--line)}.ppmt-alertas{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}.ppmt-alerta{min-height:30px;padding:4px 10px;font-size:11px;border-radius:16px}.ppmt-alerta.ativo{background:var(--accent);color:#fff}.ppmt-atualiza summary,.panel>summary{cursor:pointer}.ppmt-atualiza input[type=file]{margin:8px 0}`;document.head.appendChild(css);
})();
