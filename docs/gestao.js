'use strict';
(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(n||0),stamp=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco'}):'Não registrado',duration=n=>Number.isFinite(n)?Math.floor(Math.round(n)/60)+'min '+String(Math.round(n)%60).padStart(2,'0')+'s':'Não medido',percent=(n,d)=>d?fmt(n/d*100)+'%':'—';
 let authorized=false,page=0,state=null,revision='',lastDataAt=0,lastRevisionCheck=0,loadSerial=0,loadController=null,pollBusy=false,queryTimer=null,actionBusy=false,auditOffset=0,auditNext=null,photoSerial=0,selected=new Map(),deleteSnapshot=null,liveSocket=null,liveGeneration=0,liveRetryTimer=null,liveRefreshTimer=null,globalTreeTotal=null;
 const photoCache=new Map(),filterKeys=['month','day','inspector','feeder','classification','state','abertura'],multiKeys=['inspector','feeder','classification','state','abertura'];
 // Filtros de lista: marcam várias opções. A escolha é só da caixa, sem atributo, para o Limpar filtros do formulário desmarcar tudo.
 const marcados=id=>[...$(id).querySelectorAll('.msel-lista input:checked')].map(i=>i.value);
 const rotuloMulti=id=>{const c=[...$(id).querySelectorAll('.msel-lista input:checked')];$(id).querySelector('summary').textContent=!c.length?'Todos':c.length===1?c[0].nextElementSibling.textContent:c.length+' marcadas';};
 const marcaMulti=(id,valores)=>{$(id).querySelectorAll('.msel-lista input').forEach(i=>{i.checked=valores.includes(i.value);});rotuloMulti(id);};
 const feedback=text=>{$('feedback').textContent=text||'';$('feedback').hidden=!text;};
 // Dois painéis que pedem a mesma lista ao mesmo tempo usam uma única consulta.
 const sharedReads=new Map();
 function api(path,body,signal){
  if(body!==undefined||signal||!/^\/api\/(vera|routes)/.test(path))return request(path,body,signal);
  if(!sharedReads.has(path))sharedReads.set(path,request(path).finally(()=>sharedReads.delete(path)));
  return sharedReads.get(path);
 }
 async function request(path,body,signal){const r=await fetch(path,{method:body===undefined?'GET':'POST',cache:'no-store',credentials:'same-origin',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:signal||AbortSignal.timeout(90000)});let d;try{d=await r.json();}catch{throw Error('Resposta inválida do servidor. Tente novamente.');}if(!r.ok){if(r.status===401||r.status===403&&path.startsWith('/api/control/'))lock();throw Object.assign(Error(d.error||'Consulta não concluída.'),{status:r.status});}return body===undefined?especiesVera(path,d):d;}
 // Existentes aparecem com o nome do VERA; o registro salvo não é alterado.
 function especiesVera(path,d){
  const E=window.CampoEspecies;
  if(!E||!d||!/^\/api\/control\/(data|tree|map|suggestions|corrections)(\?|$)/.test(path))return d;
  for(const alvo of [d,d.map].filter(Boolean))for(const key of ['records','items','points'])if(Array.isArray(alvo[key]))alvo[key]=alvo[key].map(E.exibir);
  if(d.record)d.record=E.exibir(d.record);
  return d;
 }
 function lock(){window.CampoManagementEdit?.close();window.CampoTreeHistory?.close();authorized=false;window.dispatchEvent(new Event('campo-control-logout'));stopLive();loadSerial++;loadController?.abort();loadController=null;lastDataAt=0;revision='';state=null;globalTreeTotal=null;$('headerTreeTotal').querySelector('strong').textContent='—';selected.clear();photoCache.clear();$('workspace').hidden=true;$('loginPanel').hidden=false;$('logout').hidden=true;$('refresh').hidden=true;$('live').textContent='Entre como administrador';window.CampoControlMap?.stop();if($('deleteDialog').open)$('deleteDialog').close();if($('recordDialog').open)$('recordDialog').close();if($('photoDialog').open)$('photoDialog').close();}
 async function session(){try{const d=await api('/api/auth/status');if(!d.admin){lock();$('authStatus').textContent=d.authenticated?'Sua conta é de inspetor. Use o aplicativo de campo; este painel é exclusivo do administrador.':'Entre com seu usuário e senha de administrador.';return false;}authorized=true;$('loginPanel').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;$('refresh').hidden=false;$('live').textContent='Conectado · '+(d.user?.name||'Administrador');window.CampoControlMap?.start();await load();connectLive();void auxiliary();return true;}catch(e){lock();$('authStatus').textContent=e.message;return false;}}
 function params(){const p=new URLSearchParams({page:String(page)});for(const k of filterKeys){if(multiKeys.includes(k))marcados(k).forEach(v=>p.append(k,v));else if($(k).value)p.set(k,$(k).value);}if($('query').value.trim())p.set('q',$('query').value.trim());window.CampoControlMap?.appendParams(p);return p;}
 function fillMulti(id,values){const atuais=marcados(id),signature=JSON.stringify(values);if($(id).dataset.options===signature)return;$(id).dataset.options=signature;$(id).querySelector('.msel-lista').innerHTML=values.map(v=>'<label><input type="checkbox" value="'+esc(v)+'"><span>'+esc(v)+'</span></label>').join('');marcaMulti(id,atuais);}
 function table(headers,rows){return '<table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
 function bars(id,rows){const max=Math.max(1,...rows.map(r=>r.count));$(id).innerHTML=rows.map(r=>'<div class="bar-row"><span class="bar-name" title="'+esc(r.name)+'">'+esc(r.name)+'</span><div class="bar-track"><div class="bar-fill" style="width:'+Math.round(r.count/max*100)+'%"></div></div><span class="bar-value">'+fmt(r.count)+'</span></div>').join('')||'<p>Nenhum cadastro no filtro.</p>';}
 function paint(){if(!state)return;const s=state.summary,filtered=filterKeys.some(key=>multiKeys.includes(key)?marcados(key).length:Boolean($(key).value))||Boolean($('query').value.trim());if(!filtered)globalTreeTotal=state.total;$('headerTreeTotal').querySelector('strong').textContent=fmt(globalTreeTotal??state.total);fillMulti('inspector',state.options.inspectors);fillMulti('feeder',state.options.feeders);
 const metrics=[['Cadastros mapeados',fmt(s.count),fmt(s.individual)+' individuais · '+fmt(s.grouped)+' agrupados'],['Tempo médio',duration(s.mean),s.measured+' de '+s.count+' com tempo medido'],['Necessitam poda',fmt(s.poda),percent(s.poda,s.count)+' dos cadastros'],['Árvores a identificar',fmt(s.identification),'Identificação pendente / em revisão'],['Pendentes de preenchimento',fmt(s.missing),'Campos necessários à sincronização'],['Fotos vinculadas',fmt(s.photos),'Carregadas apenas ao consultar']];$('cards').innerHTML=metrics.map(([label,value,note])=>'<div class="metric"><span>'+label+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>').join('');
 bars('feederChart',state.feeders);bars('positions',state.positions);const days=[...state.daily].reverse(),max=Math.max(1,...days.map(d=>d.count));$('dailyChart').innerHTML=days.map(d=>'<div class="day-column" title="'+esc(d.name)+': '+d.count+' cadastros"><span>'+d.count+'</span><div class="day-bar" style="height:'+Math.max(2,Math.round(d.count/max*112))+'px"></div><span>'+esc(d.name.slice(8))+'/'+esc(d.name.slice(5,7))+'</span></div>').join('')||'<p>Nenhum cadastro no período.</p>';
 $('inspectorTable').innerHTML=table(['Inspetor','Cadastros','Tempo médio','Mediana','Cadastros / hora ativa','Tempo medido','Poda','Sem identificação'],state.inspectors.map(r=>[esc(r.name),fmt(r.count),duration(r.mean),duration(r.median),r.mean?fmt(3600/r.mean):'—',r.measured+'/'+r.count,fmt(r.poda),fmt(r.identification)]));
 $('records').innerHTML=table(['Selecionar','Árvore / poste','Alimentador / vão','Inspetor','Altura','Poda','Abrir OS','Situação','Atualização',''],state.records.map(r=>['<input type="checkbox" data-select="'+esc(r.id)+'" aria-label="Selecionar '+esc(r.pole||r.id)+'" '+(selected.has(r.id)?'checked':'')+'>','<strong>'+esc(r.species||'Árvore')+'</strong><small>Poste '+esc(r.pole||'sem ID')+'</small>',esc(r.feeder||'—')+'<small>Vão '+esc(r.span||'sem ID')+'</small>',esc(r.collectionInspector||r.inspector||'—'),esc(r.height||'—')+' m',r.poda==='sim'?'<span class="tag warning">Sim</span>':esc(r.poda==='nao'?'Não':'Não avaliada'),({fato:'<span class="tag" title="Poste ou OS com poda pendente no SGM">1 · OS pendente no SGM</span>',mt0:'<span class="tag warning" style="background:#fde2e1;color:#8f1d1d;border-color:#f3a9a5" title="Árvore a 0 m da rede MT">2 · Declarada · 0 m MT</span>',sim:'<span class="tag warning" title="Inspetor marcou poda Sim">3 · Declarada · poda Sim</span>',possivel:'<small>4 · Possibilidade</small>'})[r.abertura]||'—','<span class="tag">'+esc(r.adminClassification==='producao'?'Produção':r.adminClassification==='homologacao'?'Homologação':'Sem classificação')+'</span>'+(r.missingFields.length?'<small>'+r.missingFields.length+' pendência(s)</small>':''),esc(stamp(r.updatedAt)),'<button type="button" data-record="'+esc(r.id)+'">Ver cadastro</button><button type="button" class="danger" data-delete-record="'+esc(r.id)+'">Excluir</button>']));
 $('records').querySelectorAll('[data-select]').forEach(b=>b.onchange=()=>{const r=state.records.find(r=>r.id===b.dataset.select);if(b.checked)selected.set(r.id,r);else selected.delete(r.id);paintSelection();});bindRecords($('records'));$('records').querySelectorAll('[data-delete-record]').forEach(b=>b.onclick=()=>reviewDelete([state.records.find(r=>r.id===b.dataset.deleteRecord)]));
 $('totalRows').textContent=fmt(state.total)+' cadastros';$('pageStatus').textContent='Página '+(state.page+1)+' de '+state.pages;$('previous').disabled=state.page===0;$('next').disabled=state.page+1>=state.pages;$('updated').textContent='Atualizado em '+stamp(state.generatedAt);$('sourceStatus').textContent='Drive: '+fmt(state.sources.drive)+' · Mapa da equipe: '+fmt(state.sources.shared)+' · IDs únicos';paintSelection();forecast();window.CampoControlMap?.paint(state);window.CampoAdminSpanQuality?.refresh();
 }
 function paintSelection(){$('selectedCount').textContent=selected.size?selected.size+' selecionado(s)':'Nenhum selecionado';for(const id of ['classifyProduction','classifyTest','deleteSelected'])$(id).disabled=actionBusy||selected.size===0;}
 function forecast(){if(window.CampoForecast){window.CampoForecast.paint(state);return;}const rate=state?.summary[$('forecastMode').value],qty=Number($('forecastCount').value);$('forecast').textContent=rate&&qty>0?fmt(qty*rate/3600)+' horas estimadas':'Tempo ainda não medido';}
 async function load(force=false,focus=false){
  if(!authorized||!navigator.onLine)return;
  const serial=++loadSerial;
  loadController?.abort();
  const controller=new AbortController();
  loadController=controller;
  const timer=setTimeout(()=>controller.abort(),95000);
  $('refresh').disabled=true;
  try{
   const p=params();if(force)p.set('refresh','1');
   const path='/api/control/data?'+p;
   let data;
   try{data=await api(path,undefined,controller.signal);}
   catch(error){
    if(![429,502,503,504].includes(error.status)||controller.signal.aborted)throw error;
    await new Promise(resolve=>setTimeout(resolve,1500));
    if(serial!==loadSerial||!authorized||controller.signal.aborted)return;
    p.delete('refresh');
    data=await api('/api/control/data?'+p,undefined,controller.signal);
   }
   if(serial!==loadSerial||!authorized)return;
   state=data;page=data.page;paint();lastDataAt=Date.now();
   void window.CampoControlMap?.refresh?.(focus);
   feedback(data.archive.error?'Mapa central disponível. Inventário do Drive '+(data.archive.available?'mantido de '+stamp(data.archive.at):'ainda não carregado')+': '+data.archive.error:'');
   $('live').textContent='Acompanhamento ativo';
   $('live').classList.remove('offline');
  }catch(error){
   if(serial===loadSerial){
    const message=error.name==='AbortError'?'Tempo de resposta excedido.':error.message;
    feedback(message+(lastDataAt?' A última consulta foi mantida.':' A consulta será refeita automaticamente.'));
    $('live').textContent='Atualização pendente';
    if(!lastDataAt){
     for(const id of ['dailyChart','inspectorTable','forecast'])$(id).textContent='Aguardando dados de produtividade.';
    }
   }
  }finally{
   clearTimeout(timer);
   if(serial===loadSerial){loadController=null;$('refresh').disabled=false;}
  }
 }
 function bindRecords(root){root.querySelectorAll('[data-record]').forEach(b=>b.onclick=()=>void openRecord(b.dataset.record));}
 // Na árvore do Street View, a imagem da rua faz o papel da foto.
 const faltando=r=>(r.missingFields||[]).filter(f=>f!=='Ao menos uma foto'||!window.CampoRuaArvore?.camera(r));
 async function openRecord(id){if(!authorized)return;if(window.CampoTreeHistory?.pick(id))return;const serial=++photoSerial;$('recordDialog').showModal();$('recordTitle').textContent='Carregando cadastro…';$('recordBody').textContent='';$('recordPhotos').textContent='';$('photoStatus').textContent='';try{const {record:r}=await api('/api/control/tree?id='+encodeURIComponent(id));if(serial!==photoSerial||!authorized)return;$('recordTitle').textContent=(r.species||'Árvore')+' · '+(r.pole||r.id);const fields=[['ID',r.id],['Alimentador',r.feeder],['Poste',r.pole],['Vão MT',r.span],['Local da árvore',({publico:'Público',privado:'Privado'})[r.treeSite]||'Não informado'],['Inspetor do levantamento',r.collectionInspector||r.inspector],['Último editor',r.lastInspector||r.sharedActor||r.inspector],['Altura',r.height?' '+r.height+' m':'—'],['DAP',r.dap?r.dap+' cm':'—'],['CAP',r.circ?r.circ+' cm':'—'],...['mt','bt','at'].map(k=>['Copa → '+k.toUpperCase(),r[k+'Distance']!==''&&r[k+'Distance']!=null?fmt(Number(r[k+'Distance'])*100)+' cm':'Não medida']),['Poda',r.poda||'Não avaliada'],['Posição',r.position],['Latitude / longitude',r.lat+', '+r.lon],['OS',r.os],['Criado',stamp(r.createdAt)],['Atualizado',stamp(r.updatedAt)],['Origem',(r.repositorySources||[]).join(' + ')],['Observação',r.note]];$('recordBody').innerHTML='<div class="detail-grid">'+fields.map(([name,value])=>'<div class="detail-field"><span>'+esc(name)+'</span><strong>'+esc(value??'—')+'</strong></div>').join('')+'</div>'+(faltando(r).length?'<p>Preenchimento pendente: '+esc(faltando(r).join(', '))+'</p>':'');
 window.CampoPolePruning?.mount(r,window.CampoPolePruning.compact($('recordBody'),['Alimentador','Poste','Altura','Poda']),(label,value)=>{const box=document.createElement('div'),span=document.createElement('span'),strong=document.createElement('strong');box.className='detail-field';span.textContent=label;strong.textContent=value;box.append(span,strong);return {box,value:strong};});
 window.CampoParque?.liveDetails?.(r.id,$('recordBody'));const locate=document.createElement('button');locate.type='button';locate.textContent='Ver no mapa';locate.onclick=()=>{$('recordDialog').close();window.CampoControlMap?.locateInspection(r);};$('recordBody').append(locate);window.CampoTreeHistory?.mount(r,$('recordBody'));if(window.CampoQualityAdmin&&r.adminClassification!=='homologacao'){const dispatch=document.createElement('button');dispatch.type='button';dispatch.textContent='Voltar a campo';dispatch.onclick=()=>{$('recordDialog').close();$('qualityAudit').scrollIntoView({block:'start'});void window.CampoQualityAdmin.openRecord(r.id);};$('recordBody').append(dispatch);}const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Excluir cadastro, pasta e Excel';remove.onclick=()=>{$('recordDialog').close();reviewDelete([r]);};$('recordBody').append(remove);
 const rua=window.CampoRuaArvore?.camera(r),folder=rua?'':r.folderUrl||r.photoReference;try{const url=new URL(folder);if(url.protocol==='https:'&&['drive.google.com','docs.google.com','energisa-my.sharepoint.com'].includes(url.hostname)){const link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.className='button-link';link.textContent='Abrir pasta / fotos ↗';$('recordBody').append(link);}}catch{}
 const refs=r.photos.filter(p=>p.assetId);if(!refs.length&&String(r.id).startsWith('vera-'))void fotoOriginal(r,serial);else if(refs.length){for(const [i,p]of refs.entries()){const button=document.createElement('button');button.type='button';button.textContent='Foto '+(i+1);button.onclick=()=>void showPhoto(r,p,serial,button,true);$('recordPhotos').append(button);if(i===0)void showPhoto(r,p,serial,button,false);}}else if(rua)$('recordPhotos').append(window.CampoRuaArvore.painel(rua));else $('photoStatus').textContent=r.photos.length?'Fotos disponíveis na pasta do cadastro.':'Sem fotos vinculadas.';
 }catch(e){if(serial===photoSerial)$('recordBody').textContent=e.message;}}
 // Atualizada sem foto nova: mostra a foto do levantamento original.
 async function fotoOriginal(r,serial){try{const {image}=await api('/api/vera/photo?id='+encodeURIComponent(r.externalId||r.id.slice(5)));if(serial!==photoSerial||!authorized)return;if(!/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(image||''))throw Error();const img=document.createElement('img');img.src=image;img.alt='Foto do levantamento original';img.className='vera-thumb';img.title='Clique para ampliar';img.onclick=()=>window.GestaoVisor?.open(image,[],0,r.pole,r.id);$('recordPhotos').append(img);$('photoStatus').textContent='Foto do levantamento original.';}catch{if(serial===photoSerial)$('photoStatus').textContent='Sem fotos vinculadas.';}}
 async function showPhoto(r,p,serial,button,expand){button.disabled=true;try{const key=r.id+':'+p.assetId+':'+r.updatedAt;let image=photoCache.get(key);if(!image){image=(await api('/api/shared/photo?id='+encodeURIComponent(r.id)+'&asset='+encodeURIComponent(p.assetId))).image;if(!/^data:image\/(?:jpe?g|png|webp);base64,[a-z0-9+/=]+$/i.test(image))throw Error('Foto inválida.');photoCache.set(key,image);while(photoCache.size>6)photoCache.delete(photoCache.keys().next().value);}if(serial!==photoSerial||!authorized)return;button.innerHTML='<img alt="Foto da árvore" src="'+image+'">';if(expand){const own=r.photos.filter(x=>x.assetId);window.GestaoVisor.open(image,own.map(x=>({load:window.GestaoVisor.shared(r.id,x.assetId)})),Math.max(0,own.indexOf(p)),r.pole,r.id);}}catch(e){if(serial===photoSerial)$('photoStatus').textContent=e.message;}finally{button.disabled=false;}}
 async function audit(){if(!authorized)return;const p=new URLSearchParams({offset:String(auditOffset),case:$('auditCase').value});for(const id of ['month','day'])if($(id).value)p.set(id,$(id).value);marcados('inspector').forEach(v=>p.append('actor',v));try{const d=await api('/api/admin/audit?'+p);if(!authorized)return;auditNext=d.nextOffset;const s=d.summary,den=d.users.reduce((n,r)=>n+Number(r.creations||0)+Number(r.edits||0),0);$('auditCards').innerHTML=[['Edições',s.edits||0],['Taxa de edição',percent(s.edits||0,den)],['Entre usuários',percent(s.crossEdits||0,s.edits||0)],['Pedidos de exclusão',s.requests||0]].map(([label,value])=>'<div class="audit-metric">'+label+'<strong>'+esc(value)+'</strong></div>').join('');$('auditUsers').innerHTML=table(['Usuário','Cadastros','Edições','Taxa de edição','Entre usuários','Pedidos'],d.users.map(r=>[esc(r.actor),fmt(r.creations),fmt(r.edits),percent(r.edits,r.creations+r.edits),fmt(r.crossEdits),fmt(r.requests)]));const names={create:'Cadastro',edit:'Edição',request:'Pedido de exclusão',delete:'Exclusão',review:'Análise'};$('auditEvents').innerHTML=d.events.map(e=>'<details class="event-item"><summary>'+esc(names[e.kind]||e.kind)+' · '+esc(e.actor)+' · '+esc(e.pole||e.treeId)+'</summary><p>'+esc(stamp(e.at))+' · '+esc(e.feeder||'')+'</p>'+(e.changes.length?table(['Campo','Antes','Depois'],e.changes.map(c=>[esc(c.field),esc(c.before??'—'),esc(c.after??'—')])):'')+(e.kind==='delete'?'<span class="tag">Já excluído · histórico preservado</span>':'<button type="button" data-record="'+esc(e.treeId)+'">Ver cadastro</button>')+'</details>').join('')||'<p>Nenhuma ação neste filtro.</p>';bindRecords($('auditEvents'));$('auditPrevious').disabled=auditOffset===0;$('auditNext').disabled=auditNext===null;$('auditPage').textContent='Página '+(Math.floor(auditOffset/100)+1);}catch(e){$('auditEvents').textContent=e.message;}}
 async function presence(){if(!authorized)return;try{const d=await api('/api/admin/presence');if(!authorized)return;$('presence').innerHTML=table(['Nome / conta','Aparelho','Atividade','Último sinal','Localização'],d.sessions.map(r=>[esc(r.name)+'<small>'+esc(r.email||'')+'</small>',r.device?esc(r.device.model||'Modelo não informado')+'<small>'+esc([r.device.system,r.device.version].filter(Boolean).join(' '))+'</small>':'—',r.active&&Date.now()-Date.parse(r.last_seen)<=120000?'<span class="tag">Ativo recentemente</span>':'Sem sinal recente',esc(stamp(r.last_seen)),r.lat!=null&&r.lon!=null?'<button type="button" data-position="'+esc(r.lat+','+r.lon)+'">Ver posição</button><small>±'+fmt(r.accuracy)+' m · '+esc(stamp(r.location_at))+'</small>':'GPS indisponível']));$('presence').querySelectorAll('[data-position]').forEach(b=>b.onclick=()=>{const [lat,lon]=b.dataset.position.split(',').map(Number);location.hash='mapa';window.CampoControlMap?.locate({lat,lon,species:'Última posição da equipe'});});}catch(e){$('presence').textContent=e.message;}}
 async function requests(){if(!authorized)return;try{const d=await api('/api/shared/admin/deletions');if(!authorized)return;$('deletionRequests').innerHTML=d.requests.map(r=>'<div class="event-item"><strong>'+esc(r.actor)+' · '+esc(r.status)+'</strong><p>'+esc(r.reason)+' · '+esc(stamp(r.created_at))+'</p><button type="button" data-evidence="'+esc(r.id)+'">Ver evidência / analisar</button></div>').join('')||'<p>Nenhuma solicitação.</p>';$('deletionRequests').querySelectorAll('[data-evidence]').forEach(b=>b.onclick=()=>void evidence(b.dataset.evidence));}catch(e){$('deletionRequests').textContent=e.message;}}
 async function evidence(id){try{const {request:r}=await api('/api/shared/admin/evidence?id='+encodeURIComponent(id));if(!authorized)return;$('recordTitle').textContent='Pedido de exclusão · '+r.actor;$('recordBody').textContent='';$('recordPhotos').textContent='';$('photoStatus').textContent='';const p=document.createElement('p');p.textContent=r.reason+' · '+stamp(r.created_at)+' · GPS '+r.evidence.lat+', '+r.evidence.lon+' · '+(r.evidence.address||'Sem endereço disponível');$('recordBody').append(p);const image=r.evidence.annotated||r.evidence.original;if(/^data:image\/(?:jpe?g|png|webp);base64,[a-z0-9+/=]+$/i.test(image)){const img=document.createElement('img');img.src=image;img.alt='Evidência da solicitação';img.style.maxWidth='100%';$('recordPhotos').append(img);}if(r.status==='pending')for(const [decision,label]of [['approve','Aprovar exclusão'],['reject','Recusar pedido']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{if(!confirm(label+' desta árvore?'+(decision==='approve'?' A árvore será removida do mapa e a pasta será enviada à lixeira do Drive.':'')))return;b.disabled=true;try{await api('/api/shared/admin/review',{id,decision,note:''});$('recordDialog').close();await load();void auxiliary();}catch(e){$('photoStatus').textContent=e.message;b.disabled=false;}};$('recordBody').append(b);}$('recordDialog').showModal();}catch(e){feedback(e.message);}}
 async function auxiliary(){await Promise.allSettled([audit(),presence(),requests()]);}
 const exportVersion=new URL(document.currentScript?.src||location.href).search;
 let exportWorker=null,exporting=false;
 async function exportarAbertura(){
  if(!authorized)return;const status=$('recordActionStatus'),q=params();q.delete('page');
  if(!q.getAll('abertura').length)['fato','mt0','sim'].forEach(v=>q.append('abertura',v));
  for(const c of ['abertura','poda','os','mt','span','key','street','municipality','inspector','photoLink'])q.append('column',c);
  status.textContent='Gerando a lista para abrir OS…';
  try{const r=await fetch('/api/control/export?'+q,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(120000)});
   if(!r.ok){const e=await r.json().catch(()=>null);throw Error(e?.error||'Não foi possível gerar a lista.');}
   const n=Number(r.headers.get('X-Campo-Record-Count'))||0;downloadExport(await r.blob(),'arbora-abrir-os-poda-'+new Date().toISOString().slice(0,10)+'.csv');
   status.textContent=n.toLocaleString('pt-BR')+' árvore(s) exportada(s) para abrir OS, na ordem de prioridade.';
  }catch(e){status.textContent=e.message;}
 }
 function downloadExport(blob,filename){
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=filename;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const exportColumns=[...document.querySelectorAll('[data-export-column]')];
 const exportExtras=$('exportExtras');
 function syncExportExtras(){
  const count=exportColumns.filter(input=>input.checked).length;
  exportExtras.checked=count===exportColumns.length;
  exportExtras.indeterminate=count>0&&count<exportColumns.length;
 }
 exportExtras.onchange=()=>{
  for(const input of exportColumns)input.checked=exportExtras.checked;
  syncExportExtras();
 };
 for(const input of exportColumns)input.onchange=syncExportExtras;
 syncExportExtras();
 function exportOptions(){
  const unit=$('exportDistanceUnit').value,from=$('exportFrom').value,to=$('exportTo').value;
  const query=new URLSearchParams({scope:'park',idMode:$('exportPoleAsId').checked?'pole':'empty',distanceUnit:unit});
  if($('exportScope').value==='filtered'){
   const park=window.CampoParque?.exportFilters();
   if(park){
    for(const [key,value] of Object.entries(park.values))if(value)query.set('park.'+key,value);
    if(park.query)query.set('parkQuery',park.query);
   }
  }
  if(from)query.set('from',from);
  if(to)query.set('to',to);
  for(const input of exportColumns)if(input.checked)query.append('column',input.dataset.exportColumn);
  return {query,unit,filename:'arbora-template-vera-'+unit+'-'+(from||'inicio')+'-'+(to||new Date().toISOString().slice(0,10))};
 }
 function exportNotes(total,unit,counts,driveAvailable){
  const notes=[fmt(total)+' cadastros exportados · distâncias em '+unit];
  if(counts.adjustable)notes.push(fmt(counts.adjustable)+' medida(s) com sugestão de ajuste');
  if(counts.review)notes.push(fmt(counts.review)+' medida(s) para conferir');
  if(counts.missing)notes.push(fmt(counts.missing)+' campo(s) de distância sem valor exportável');
  if(!driveAvailable)notes.push('Drive indisponível, exportação gerada com a base VERA e os cadastros da base central');
  return notes;
 }
 const especiesNota=e=>e?[fmt(e.trocadas)+' com a espécie trocada para o nome do VERA',...(e.semNome?[fmt(e.semNome)+' sem nome igual no VERA']:[])]:[];
 function exportBusy(busy,canCancel=false){
  exporting=busy;
  $('exportAllBases').disabled=$('exportVeraZip').disabled=$('exportMissing').disabled=busy;
  $('cancelVeraZip').hidden=!canCancel;
 }
 function finishExportWorker(){
  exportWorker?.terminate();
  exportWorker=null;
  exportBusy(false);
 }
 // Datas, altura, DAP e posição que faltam no template saem da própria base do parque e da MO PODA.
 async function templateContext(){
  try{
   const trees=window.CampoParque?.unifiedSnapshot?.()?.trees||[],bridge=window.GestaoVeraBridge;
   const pruning=bridge?.pruning||await bridge?.pruningHistory?.()||null;
   return CampoVeraTemplate.contexto(trees,pruning?.rows,CampoEspecies.nome);
  }catch{return null;}
 }
 function completeCsv(text,context,dropId){
  const [headers,...rows]=CampoEspecies.lerCsv(text.replace(/^\uFEFF/,''));let dates=0,estimated=0;
  const done=rows.map(row=>{const r=CampoVeraTemplate.completar(headers,row,'',context);if(r.feito.includes('data'))dates++;if(r.feito.some(f=>f!=='data'))estimated++;return r.row;});
  const at=dropId?headers.indexOf('ID DA ARVORE'):-1,cut=row=>at<0?row:row.filter((_,i)=>i!==at);
  return {csv:CampoVeraTemplate.csv(cut(headers),done.map(cut)),dates,estimated};
 }
 async function exportAllBases(){
  if(!authorized||exporting)return;
  const status=$('exportStatus'),{query,unit,filename}=exportOptions();
  exportBusy(true);
  status.textContent='Preparando o template VERA…';
  try{
   const dropId=!query.getAll('column').includes('treeId');if(dropId)query.append('column','treeId');
   const context=await templateContext();
   const response=await fetch('/api/control/export?'+query,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(120000)});
   if(!response.ok){
    const error=await response.json().catch(()=>null);
    throw Error(error?.error||'Não foi possível gerar a exportação.');
   }
   const count=key=>Number(response.headers.get('X-Campo-'+key))||0;
   const complete=completeCsv(await response.text(),context,dropId);
   const especies=CampoEspecies.padronizarCsv(complete.csv);
   if(!authorized)return;
   downloadExport(new Blob([especies.csv],{type:'text/csv;charset=utf-8'}),filename+'.csv');
   const counts={adjustable:count('Distance-Adjustable'),review:count('Distance-Review'),missing:count('Distance-Missing')};
   status.textContent=exportNotes(count('Record-Count'),unit,counts,response.headers.get('X-Campo-Archive-Available')!=='0').concat(especiesNota(especies),complete.dates?[fmt(complete.dates)+' datas recuperadas']:[],complete.estimated?[fmt(complete.estimated)+' com dado estimado, marcado na observação']:[]).join(' · ')+'.';
  }catch(e){status.textContent=e.message;}
  finally{exportBusy(false);}
 }
 function exportVeraZip(){
  if(!authorized||exporting)return;
  const status=$('exportStatus'),{query,unit,filename}=exportOptions();
  query.set('format','package');
  status.textContent='Preparando a lista de cadastros e fotos…';
  try{
   const worker=new Worker('vera-export-worker.js'+exportVersion);
   exportWorker=worker;
   exportBusy(true,true);
   worker.onmessage=({data})=>{
    if(exportWorker!==worker||!authorized)return;
    if(data.part){
     downloadExport(data.part.archive,filename+'-parte-'+data.part.index+'.zip');
     status.textContent='Parte '+data.part.index+' do ZIP baixada. Montando a próxima…';
     return;
    }
    if(data.progress){
     const {processed,total,saved}=data.progress;
     status.textContent='Preparando ZIP · '+fmt(processed)+' de '+fmt(total)+' cadastros · '+fmt(saved)+' fotos incluídas.';
     return;
    }
    try{
     if(data.error)throw Error(data.error);
     downloadExport(data.archive,filename+(data.parts>1?'-parte-'+data.parts:'')+'.zip');
     const notes=exportNotes(data.total,unit,data.counts,data.driveAvailable);
     notes.push(...especiesNota(data.especies),fmt(data.saved)+' fotos no ZIP');
     if(data.parts>1)notes.push('dividido em '+data.parts+' partes: extraia todas na mesma pasta (a planilha está na última)');
     if(data.remote)notes.push(fmt(data.remote)+' fotos acessíveis por link externo');
     if(data.missing)notes.push(fmt(data.missing)+' arquivos de foto indisponíveis');
     if(data.noPhotos)notes.push(fmt(data.noPhotos)+' cadastros sem fotos listadas');
     status.textContent=notes.join(' · ')+'.';
    }catch(e){status.textContent=e.message;}
    finally{finishExportWorker();}
   };
   worker.onerror=()=>{
    if(exportWorker!==worker)return;
    status.textContent='Falha ao preparar o ZIP. Tente novamente ou reduza o período.';
    finishExportWorker();
   };
   void templateContext().then(context=>worker.postMessage({query:query.toString(),context}));
  }catch(e){status.textContent=e.message;finishExportWorker();}
 }
 let missingFiles=null;
 async function exportMissing(){
  if(!authorized||exporting)return;
  const status=$('missingStatus'),file=$('missingReport').files[0],box=$('missingResult');
  box.replaceChildren();missingFiles=null;
  if(!file){status.textContent='Escolha primeiro o Relatório Diário de Árvores do VERA (arquivo CSV).';return;}
  exportBusy(true);status.textContent='Cruzando o ÁRBORA com o relatório do VERA…';
  try{
   const report=CampoVeraTemplate.lerRelatorio(await file.text(),CampoEspecies.lerCsv),context=await templateContext();
   if(!context||!Object.keys(context.datas).length)throw Error('A base do parque ainda não carregou. Abra "Risco VERA", espere a lista aparecer e tente de novo.');
   const query=new URLSearchParams({scope:'park',idMode:$('exportPoleAsId').checked?'pole':'empty',distanceUnit:'cm',format:'package'});
   for(const column of CampoVeraTemplate.PEDIR)query.append('column',column);
   const response=await fetch('/api/control/export?'+query,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(180000)}),data=await response.json().catch(()=>null);
   if(!response.ok||!data?.rows)throw Error(data?.error||'Não foi possível ler os cadastros.');
   if(!authorized)return;
   const names=CampoEspecies.padronizarLinhas(data.headers,data.rows.map(r=>r.values)).rows;
   const fora=$('missingPreviews').checked?[]:(window.CampoParque?.unifiedSnapshot?.()?.trees||[]).filter(CampoParqueRegistros.previa).map(t=>String(t.campoId||t.id));
   const result=CampoVeraTemplate.separar(data.headers,data.rows.map((r,i)=>({id:r.id,values:names[i]})),report,context,new Set(fora));
   const day=new Date().toLocaleDateString('en-CA',{timeZone:'America/Rio_Branco'}),extra=['MOTIVO','ID DA ARVORE',...CampoVeraTemplate.COLUNAS];
   missingFiles=[
    ['Baixar template só do que falta',result.prontas,CampoVeraTemplate.COLUNAS,'arbora-template-vera-so-o-que-falta-'+day+'.csv'],
    ['Baixar o que precisa de correção',result.pendentes,extra,'arbora-vera-corrigir-antes-'+day+'.csv'],
    ['Baixar possíveis repetidas',result.repetidas,extra,'arbora-vera-possiveis-repetidas-'+day+'.csv'],
    ['Baixar prévias do Street View',result.previas,extra,'arbora-vera-previas-street-view-'+day+'.csv']
   ];
   const species=CampoVeraTemplate.COLUNAS.indexOf('ESPECIE'),unnamed=result.prontas.filter(r=>r[species]==='NAO ESPECIFICADO').length;
   const list=(title,object)=>{const keys=Object.keys(object);if(!keys.length)return;const p=document.createElement('p');p.className='small';p.textContent=title+keys.sort((a,b)=>object[b]-object[a]).map(k=>k+' ('+fmt(object[k])+')').join(' · ');box.append(p);};
   for(const [text,rows,headers,name] of missingFiles){if(!rows.length)continue;const b=document.createElement('button');b.type='button';b.textContent=text+' ('+fmt(rows.length)+')';b.onclick=()=>downloadExport(new Blob([CampoVeraTemplate.csv(headers,rows)],{type:'text/csv;charset=utf-8'}),name);box.append(b);}
   list('Preenchido na extração: ',result.preenchidos);list('Motivos para corrigir antes: ',result.motivos);
   status.textContent=[fmt(data.rows.length)+' no ÁRBORA',fmt(result.foram)+' já estão no VERA',fmt(result.prontas.length)+' prontas para enviar',fmt(result.pendentes.length)+' para corrigir antes',fmt(result.repetidas.length)+' possíveis repetidas',...(result.previas.length?[fmt(result.previas.length)+' prévias do Street View ficaram de fora']:[]),...(unnamed?[fmt(unnamed)+' prontas ainda sem espécie']:[]),...(report.semId?[fmt(report.semId)+' linhas do relatório sem ID do ÁRBORA']:[])].join(' · ')+'.';
  }catch(e){status.textContent=e.message;}
  finally{exportBusy(false);}
 }
 $('exportMissing').onclick=()=>void exportMissing();
 $('cancelVeraZip').onclick=()=>{finishExportWorker();$('exportStatus').textContent='Exportação ZIP cancelada.';};
 window.addEventListener('campo-control-logout',()=>{finishExportWorker();$('exportStatus').textContent='';missingFiles=null;$('missingStatus').textContent='';$('missingResult').replaceChildren();});
 function stopLive(){liveGeneration++;clearTimeout(liveRetryTimer);clearTimeout(liveRefreshTimer);liveRefreshTimer=null;const socket=liveSocket;liveSocket=null;if(socket&&socket.readyState<2)socket.close(1000,'Painel pausado');}
 // Vários inspetores salvando juntos viram uma atualização a cada 15 s, não uma por cadastro.
 let lastLiveRefresh=0;
 function queueLiveRefresh(){if(liveRefreshTimer)return;liveRefreshTimer=setTimeout(()=>{liveRefreshTimer=null;if(!authorized||document.hidden||!navigator.onLine)return;if(actionBusy){queueLiveRefresh();return;}lastLiveRefresh=Date.now();void load();void auxiliary();window.CampoParque?.refreshSoon?.();},Math.max(250,15000-(Date.now()-lastLiveRefresh)));}
 function connectLive(){if(!authorized||document.hidden||!navigator.onLine||typeof WebSocket!=='function')return;stopLive();const generation=liveGeneration,scheme=location.protocol==='https:'?'wss:':'ws:',socket=new WebSocket(scheme+'//'+location.host+'/api/control/live');liveSocket=socket;socket.onopen=()=>{if(generation!==liveGeneration)return;liveRetryTimer=null;$('live').textContent='Tempo real conectado';$('live').classList.remove('offline');};socket.onmessage=event=>{if(generation!==liveGeneration)return;try{const data=JSON.parse(event.data);if(data.type==='change'){queueLiveRefresh();if(data.kind?.startsWith('route-'))window.CampoRoutePlanner?.refresh?.();if(data.kind==='tree-corrections')void window.CampoQualityAdmin?.refresh();}}catch{}};socket.onerror=()=>{};socket.onclose=()=>{if(generation!==liveGeneration)return;liveSocket=null;if(!authorized||document.hidden||!navigator.onLine)return;$('live').textContent='Tempo real reconectando · contingência ativa';liveRetryTimer=setTimeout(connectLive,3000);};}
 async function poll(){if(!authorized||pollBusy||document.hidden)return;if(!navigator.onLine){$('live').textContent='Offline · última consulta mantida';$('live').classList.add('offline');return;}window.CampoRoutePlanner?.poll?.();if(loadController)return;if(lastDataAt&&liveSocket?.readyState===1&&Date.now()-lastRevisionCheck<60000){if(Date.now()-lastDataAt>=30000)await presence();return;}pollBusy=true;try{const d=await api('/api/control/revision');lastRevisionCheck=Date.now();if(d.revision!==revision||Date.now()-lastDataAt>=60000){revision=d.revision;await load();await auxiliary();}else if(Date.now()-lastDataAt>=30000)await presence();}catch(e){feedback(e.message+' A contingência tentará novamente em 10 s.');}finally{pollBusy=false;}}
 function reviewDelete(list,options={}){
  const dialog=$('deleteDialog');
  if(!authorized||actionBusy||!list.length||dialog.open)return;
  deleteSnapshot={list:structuredClone(list),run:options.run};
  $('deleteReview').innerHTML=table(['Árvore / poste','ID do cadastro','Classificação','Data do levantamento'],list.map(r=>[
   esc(r.species||r.suggestedSpecies||'Árvore')+'<small>'+esc(r.pole||'Poste sem ID')+'</small>',esc(r.externalId||r.id),
   esc(r.adminClassification==='homologacao'?'Homologação':r.adminClassification==='producao'?'PRODUÇÃO':'Sem classificação'),
   esc(r.createdAt?stamp(r.createdAt):r.sourceDate||r.sourceYear||'—')
  ]));
  $('deleteDescription').textContent=options.description||'Os cadastros abaixo sairão do mapa. Se houver arquivos no Drive, as pastas e fotos irão para a lixeira e as linhas sairão do Excel consolidado. O histórico de auditoria será mantido.';
  $('deleteReviewed').checked=false;$('deleteConfirmation').value='';$('deleteFeedback').textContent='';
  $('confirmDelete').disabled=true;
  dialog.showModal();
 }
 async function changeSelected(kind,chosen=null,confirmed=false){if(!authorized||actionBusy)return;const list=chosen||[...selected.values()];if(!list.length)return;if(kind==='delete'&&!confirmed){reviewDelete(list);return;}if(kind!=='delete'&&!confirm('Classificar '+list.length+' cadastros como '+(kind==='producao'?'produção':'homologação')+'?'))return;actionBusy=true;paintSelection();let done=0;try{for(let i=0;i<list.length;i+=20){const batch=list.slice(i,i+20),data=kind==='delete'?await api('/api/admin/universe/delete',{records:batch.map(r=>({id:r.id,version:r.updatedAt,archiveVersion:r.archiveVersion,sharedVersion:r.sharedVersion,sharedDataVersion:r.sharedDataVersion,labelRevision:r.adminLabelRevision}))}):await api('/api/admin/universe/labels',{classification:kind,records:batch.map(r=>({id:r.id,labelRevision:r.adminLabelRevision}))});if(kind==='delete'&&batch.some(r=>!data.deletedIds?.includes(r.id)))throw Error('Exclusão não confirmada. Atualize antes de repetir.');for(const r of batch)selected.delete(r.id);done+=batch.length;void window.CampoControlMap?.refresh?.();$('recordActionStatus').textContent=done+' de '+list.length+' confirmados.';}await load(true);void auxiliary();}catch(e){$('recordActionStatus').textContent=done+' confirmado(s). Operação interrompida: '+e.message;}finally{actionBusy=false;paintSelection();}}
 $('loginForm').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api('/api/auth/login',{username:$('username').value,password:$('password').value});sessionStorage.removeItem('campo-admin-session');await session();}catch(error){$('authStatus').textContent=error.message;}finally{$('password').value='';$('password').type='password';b.disabled=false;}};
 $('recoveryForm').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const d=await api('/api/admin/login',{password:$('recoveryPassword').value});sessionStorage.setItem('campo-admin-session',d.token);await session();}catch(error){$('authStatus').textContent=error.message;}finally{$('recoveryPassword').value='';$('recoveryPassword').type='password';b.disabled=false;}};
 document.querySelectorAll('[data-password]').forEach(b=>b.onclick=()=>{const input=$(b.dataset.password);input.type=input.type==='password'?'text':'password';b.textContent=input.type==='password'?'Mostrar':'Ocultar';b.setAttribute('aria-pressed',String(input.type==='text'));});
 $('logout').onclick=async()=>{try{await api('/api/auth/logout',{});await api('/api/admin/logout',{});sessionStorage.removeItem('campo-admin-session');lock();}catch(e){feedback(e.message);}};$('refresh').onclick=()=>{void load(true);void auxiliary();window.CampoRoutePlanner?.refresh?.();void window.CampoVeraDashboard?.load(true);};
 let multiTimer;const aplicaFiltros=()=>{page=0;auditOffset=0;window.CampoControlMap?.refreshNetwork?.();window.CampoQualityAdmin?.reset();void load(false,true);void auxiliary();};for(const id of filterKeys)if(!multiKeys.includes(id))$(id).onchange=aplicaFiltros;
 for(const id of multiKeys)$(id).onchange=e=>{if(e.target.type!=='checkbox')return;rotuloMulti(id);clearTimeout(multiTimer);multiTimer=setTimeout(aplicaFiltros,250);};
 $('filters').addEventListener('click',e=>{const b=e.target.closest?.('[data-ms]');if(!b)return;const d=b.closest('.msel');d.querySelectorAll('.msel-lista label').forEach(l=>{if(b.dataset.ms==='nenhum')l.querySelector('input').checked=false;else if(!l.hidden)l.querySelector('input').checked=true;});rotuloMulti(d.id);clearTimeout(multiTimer);multiTimer=setTimeout(aplicaFiltros,250);});
 $('filters').addEventListener('input',e=>{if(!e.target.classList?.contains('msel-busca'))return;const q=e.target.value.toLocaleLowerCase('pt-BR');e.target.closest('.msel').querySelectorAll('.msel-lista label').forEach(l=>{l.hidden=!l.textContent.toLocaleLowerCase('pt-BR').includes(q);});});
 $('filters').addEventListener('toggle',e=>{const d=e.target;if(!d.classList?.contains('msel')||!d.open)return;const p=d.querySelector('.msel-pop');p.style.left='';p.style.right='';if(p.getBoundingClientRect().right>innerWidth-8){p.style.left='auto';p.style.right='0';}},true);
 document.addEventListener('click',e=>{document.querySelectorAll('.msel[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;});});
 $('filters').onsubmit=e=>e.preventDefault();$('filters').onreset=()=>setTimeout(()=>{for(const id of multiKeys){rotuloMulti(id);$(id).querySelectorAll('.msel-lista label').forEach(l=>{l.hidden=false;});$(id).open=false;}aplicaFiltros();},0);$('query').oninput=()=>{clearTimeout(queryTimer);queryTimer=setTimeout(()=>{page=0;window.CampoQualityAdmin?.reset();void load(false,true);},300);};$('previous').onclick=()=>{page=Math.max(0,page-1);void load();};$('next').onclick=()=>{page++;void load();};$('forecastHours').oninput=forecast;$('forecastCount').oninput=forecast;$('forecastMode').onchange=forecast;
 $('onlyHomologation').onclick=()=>{window.CampoControl.clearFilters();marcaMulti('classification',['homologacao']);void load();};$('allRecords').onclick=()=>window.CampoControl.clearFilters();$('aberturaPrioridade').onclick=()=>{marcaMulti('abertura',['mt0','sim']);page=0;void load();};$('aberturaExportar').onclick=()=>void exportarAbertura();$('selectPage').onclick=()=>{for(const r of state?.records||[])selected.set(r.id,r);paint();};$('clearSelection').onclick=()=>{selected.clear();paint();};$('classifyProduction').onclick=()=>void changeSelected('producao');$('classifyTest').onclick=()=>void changeSelected('homologacao');$('deleteSelected').onclick=()=>void changeSelected('delete');
 $('exportAllBases').onclick=()=>void exportAllBases();
 $('exportVeraZip').onclick=exportVeraZip;
 $('auditCase').onchange=()=>{auditOffset=0;void audit();};$('auditPrevious').onclick=()=>{auditOffset=Math.max(0,auditOffset-100);void audit();};$('auditNext').onclick=()=>{if(auditNext!==null){auditOffset=auditNext;void audit();}};
 const deleteDialog=$('deleteDialog');
 let confirmingDelete=false;
 const checkDelete=()=>{$('confirmDelete').disabled=confirmingDelete||!$('deleteReviewed').checked||$('deleteConfirmation').value!=='EXCLUIR';};
 $('deleteReviewed').onchange=checkDelete;
 $('deleteConfirmation').oninput=checkDelete;
 $('cancelDelete').onclick=()=>{if(!confirmingDelete)deleteDialog.close();};
 deleteDialog.addEventListener('cancel',event=>{if(confirmingDelete)event.preventDefault();});
 deleteDialog.addEventListener('close',()=>{if(!deleteDialog.open){deleteSnapshot=null;$('deleteConfirmation').value='';}});
 $('deleteForm').onsubmit=async event=>{
  event.preventDefault();
  if(!authorized||!deleteSnapshot||$('confirmDelete').disabled)return;
  const {list,run}=deleteSnapshot;
  if(!run){deleteDialog.close();await changeSelected('delete',list,true);return;}
  confirmingDelete=true;checkDelete();$('cancelDelete').disabled=true;
  $('deleteFeedback').textContent='Excluindo cadastro…';
  try{
   await run();
   list.forEach(record=>selected.delete(record.id));
   deleteDialog.close();
   $('recordActionStatus').textContent='Cadastro excluído.';
   void load(true);void auxiliary();void window.CampoParque?.refresh();void window.CampoQualityAdmin?.refresh();
  }catch(e){$('deleteFeedback').textContent=e.message;}
  finally{confirmingDelete=false;$('cancelDelete').disabled=false;checkDelete();}
 };
 $('closeRecord').onclick=()=>$('recordDialog').close();$('recordDialog').addEventListener('close',()=>{photoSerial++;$('recordPhotos').textContent='';});$('closePhoto').onclick=()=>$('photoDialog').close();$('photoDialog').addEventListener('close',()=>$('largePhoto').removeAttribute('src'));
 const dark=localStorage.getItem('campo-theme')==='dark';document.documentElement.classList.toggle('dark',dark);$('theme').onclick=()=>{const on=document.documentElement.classList.toggle('dark');localStorage.setItem('campo-theme',on?'dark':'light');};
 document.querySelectorAll('nav a').forEach(a=>a.onclick=()=>{document.querySelectorAll('nav a').forEach(n=>n.classList.toggle('active',n===a));});
 window.CampoControl={api,load,openRecord,reviewDelete,updateBusy:()=>actionBusy||exporting,mapParams:()=>params(),clearFilters:()=>{for(const id of filterKeys){if(multiKeys.includes(id))marcaMulti(id,[]);else $(id).value='';}$('query').value='';aplicaFiltros();},authorized:()=>authorized,filters:()=>({feeder:marcados('feeder').length===1?marcados('feeder')[0]:'',feeders:marcados('feeder')}),search:query=>{$('query').value=query;page=0;return load();}};
 setInterval(()=>void poll(),10000);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLive();else if(authorized){connectLive();void poll();}else void session();});window.addEventListener('online',()=>{connectLive();void poll();});window.addEventListener('offline',()=>{stopLive();$('live').textContent='Offline · última consulta mantida';$('live').classList.add('offline');});void session();
})();
