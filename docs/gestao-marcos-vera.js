'use strict';
// Marcos do template VERA: mostra o que já foi, define o marco inicial e registra cada extração de árvores novas.
window.CampoMarcosVera=(()=>{
 const base='/api/control/vera-marcos',version=new URL(document.currentScript?.src||location.href).search;
 const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('pt-BR').format(n||0);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const stamp=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco',dateStyle:'short',timeStyle:'short'}):'';
 // Quem lê a lista é o VERA: a espécie sai com o nome do catálogo dele.
 const nome=v=>window.CampoEspecies?window.CampoEspecies.nome(v):v;
 const plural=(n,one,many)=>fmt(n)+' '+(n===1?one:many);
 let marcos=[],published=false,seen=false,serial=0,checked=null;
 async function api(path,body){
  const r=await fetch(base+path,{method:body===undefined?'GET':'POST',cache:'no-store',credentials:'same-origin',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok||!data)throw Object.assign(Error(data?.error||'Não foi possível consultar os marcos.'),{status:r.status});
  return data;
 }
 const active=()=>marcos.filter(marco=>!marco.undoneAt),last=()=>active()[0]||null;
 const isNew=()=>published&&Boolean(last())&&$('exportWhich').value==='novas';
 function paint(){
  const marco=last(),which=$('exportWhich');
  $('marcosVera').hidden=!published;$('exportWhichLabel').hidden=!published;
  if(!published)return;
  which.querySelector('[value=novas]').disabled=!marco;
  if(!marco)which.value='todas';else if(!which.dataset.touched)which.value='novas';
  $('marcoInicial').hidden=Boolean(marco);
  $('marcoAlteradas').hidden=!marco;
  $('marcoResumo').textContent=marco?'Último marco: '+stamp(marco.takenAt)+', com '+plural(marco.total,'árvore','árvores')+'.':'Falta dizer qual foi a última extração enviada ao VERA. Até lá, o template sai com o parque inteiro.';
  $('marcosLista').innerHTML=marcos.length?'<table><thead><tr>'+['Quando','Tipo','Árvores','Quem registrou','Situação',''].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+marcos.map(m=>'<tr><td>'+esc(stamp(m.takenAt))+'</td><td>'+(m.kind==='inicial'?'Marco inicial':'Extração')+'</td><td>'+fmt(m.total)+'</td><td>'+esc(m.actor)+'</td><td>'+(m.undoneAt?'Desfeita em '+esc(stamp(m.undoneAt)):'Vale')+'</td><td>'
   +(m.arquivo&&!m.undoneAt?'<button type="button" data-marco-baixar="'+esc(m.id)+'">Baixar de novo</button> ':'')+(m===marco?'<button type="button" data-marco-desfazer="'+esc(m.id)+'">Desfazer</button>':'')+'</td></tr>').join('')+'</tbody></table>':'<p class="small">Nenhuma extração registrada.</p>';
 }
 async function count(){
  const run=++serial,note=$('marcoNovas');note.textContent='';$('exportPreviasLabel').hidden=true;$('marcoRepetidas').hidden=true;
  if(!last()||!seen)return;
  note.textContent='Contando as árvores novas…';
  try{
   const data=await api('/novas');if(run!==serial)return;
   note.textContent=data.pendentes?plural(data.pendentes,'árvore nova desde então.','árvores novas desde então.'):'Nenhuma árvore nova desde então.';
   previews(data.previas);
   repeated(data.repetidas);
  }catch(e){if(run===serial)note.textContent=e.message;}
 }
 function previews(n=0){
  $('exportPreviasLabel').hidden=!n||$('exportWhich').value!=='novas';$('exportPreviasLabel').dataset.total=n;
  $('exportPreviasTexto').textContent='Levar também '+plural(n,'prévia do Street View','prévias do Street View')+', com medidas estimadas pela imagem. Se ficarem de fora, continuam novas.';
 }
 function repeated(list=[]){
  $('marcoRepetidas').hidden=!list.length;if(!list.length)return;
  $('marcoRepetidasTitulo').textContent=plural(list.length,'árvore nova parece repetir uma já enviada','árvores novas parecem repetir uma já enviada')+' (mesma espécie, a até 3 m)';
  $('marcoRepetidasLista').innerHTML='<ul>'+list.slice(0,60).map(t=>'<li>'+esc(t.especie||'Árvore')+' · poste '+esc(t.poste||'sem ID')+' · '+esc(t.alimentador)+' · a '+fmt(t.metros)+' m da já enviada</li>').join('')+'</ul>'+(list.length>60?'<p class="small">Mostrando 60 de '+fmt(list.length)+'.</p>':'');
 }
 async function refresh(){
  try{marcos=(await api('')).marcos;published=true;}
  // Servidor ainda sem os marcos: a extração segue como sempre foi.
  catch(e){if(e.status===404||e.status===405||!published){published=false;marcos=[];}else{$('marcoResumo').textContent=e.message;return;}}
  paint();await count();
 }
 async function register(result,format){
  const {marco}=await api('/registrar',{id:crypto.randomUUID(),base:result.registro.base,headers:result.registro.headers,rows:result.registro.rows,options:{unit:result.registro.unit,formato:format}});
  await refresh();return marco;
 }

 // Leitura da planilha da última extração: IDs pela aba Fotos e pelo caminho da foto; sem foto, poste e coordenada.
 const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
 function script(name){return new Promise((resolve,reject)=>{const node=document.createElement('script');node.src=name+version;node.onload=resolve;node.onerror=()=>reject(Error('Não foi possível carregar o leitor de planilhas.'));document.head.append(node);});}
 function sheets(bytes){
  const files=fflate.unzipSync(bytes,{filter:f=>{if(!/^xl\/(worksheets\/sheet\d+|sharedStrings|workbook|_rels\/workbook)\.xml(\.rels)?$/.test(f.name))return false;if(f.originalSize>80000000)throw Error('Planilha grande demais.');return true;}});
  const xml=name=>{if(!files[name])return null;const doc=new DOMParser().parseFromString(new TextDecoder().decode(files[name]),'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Planilha inválida.');return doc;};
  const book=xml('xl/workbook.xml'),links=xml('xl/_rels/workbook.xml.rels');if(!book||!links)throw Error('Este arquivo não é um Excel .xlsx.');
  const strings=[...(xml('xl/sharedStrings.xml')?.getElementsByTagName('si')||[])].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent).join(''));
  const targets=new Map([...links.getElementsByTagName('Relationship')].map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
  return [...book.getElementsByTagName('sheet')].map(sheet=>{
   const target=targets.get(sheet.getAttribute('r:id'))||'',doc=xml(target.startsWith('/')?target.slice(1):'xl/'+target);
   return {name:sheet.getAttribute('name'),rows:[...(doc?.getElementsByTagName('row')||[])].map(row=>{
    const cells=[];
    for(const c of row.getElementsByTagName('c')){
     let col=0;for(const ch of (c.getAttribute('r')||'A1').replace(/\d/g,''))col=col*26+ch.charCodeAt(0)-64;
     const type=c.getAttribute('t'),value=c.getElementsByTagName('v')[0]?.textContent||'';
     cells[col-1]=type==='s'?strings[Number(value)]||'':type==='inlineStr'?[...c.getElementsByTagName('t')].map(t=>t.textContent).join(''):value;
    }
    return cells;
   })};
  });
 }
 function csv(text){
  const rows=[];let row=[],cell='',quoted=false;const sep=text.split(/\r?\n/,1)[0].includes(';')?';':',';
  for(let i=0;i<text.length;i++){const c=text[i];
   if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
   else if(c===sep&&!quoted){row.push(cell);cell='';}
   else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}
   else cell+=c;
  }
  row.push(cell);rows.push(row);return rows;
 }
 const photoId=value=>/(?:^|[\\/])arvore-([A-Za-z0-9_-]{1,100})[\\/]/.exec(String(value||''))?.[1]||'';
 // Relatório diário de árvores do VERA: a carga guarda o ID do ÁRBORA na observação de cada árvore.
 function report(tabs){
  const tab=tabs.find(t=>t.rows.length&&['IDARVORE','OBSERVACAO','ORIGEMDACRIACAO'].every(h=>t.rows[0].map(normal).includes(h)));if(!tab)return null;
  const head=tab.rows[0].map(normal),at=name=>head.indexOf(name),plain=v=>String(v??'').replace(/^="?|"$/g,'').trim();
  const linhas=tab.rows.slice(1).filter(row=>row.some(v=>String(v||'').trim())).map(row=>{
   const id=/(?:^|\|\s*)ID DA ARVORE:\s*([A-Za-z0-9_-]{1,100})(?=\s*(?:\||$))/.exec(row[at('OBSERVACAO')]||'')?.[1]||'',base={poste:plain(row[at('POSTE')]),especie:plain(row[at('ESPECIE')]).slice(0,80)};
   return id?{id,certo:true,...base}:{...base,lat:plain(row[at('LATITUDE')]),lon:plain(row[at('LONGITUDE')])};
  });
  return {linhas,total:linhas.length,aceitas:true};
 }
 function lines(tabs){
  const accepted=report(tabs);if(accepted)return accepted;
  const template=tabs.find(tab=>tab.rows.length&&['ESPECIE','LATITUDE','LONGITUDE','POSTE'].every(h=>tab.rows[0].map(normal).includes(h)));
  if(!template)throw Error('Não achei a aba Template VERA neste arquivo.');
  const photos=tabs.find(tab=>tab.rows.length&&normal(tab.rows[0][0])==='IDDOCADASTRO'),byLink=new Map(),all=new Set();
  for(const row of photos?.rows.slice(1)||[]){const id=String(row[0]||'').trim();if(!id)continue;all.add(id);for(const link of [row[3],row[4]])if(link)byLink.set(link,byLink.has(link)&&byLink.get(link)!==id?'':id);}
  const head=template.rows[0].map(normal),at=name=>head.indexOf(name),cell=(row,name)=>at(name)<0?'':String(row[at(name)]??'').trim();
  const out=template.rows.slice(1).filter(row=>row.some(v=>String(v||'').trim())).map(row=>{
   const photo=cell(row,'FOTO'),certain=photoId(photo)||byLink.get(photo)||'',column=cell(row,'IDDAARVORE')||(cell(row,'ID')!==cell(row,'POSTE')?cell(row,'ID'):'');
   if(certain)all.delete(certain);
   return {id:certain||column,...(certain&&{certo:true}),poste:cell(row,'POSTE'),lat:cell(row,'LATITUDE'),lon:cell(row,'LONGITUDE'),especie:cell(row,'ESPECIE').slice(0,80)};
  });
  const total=out.length;for(const id of all)out.push({id,certo:true});
  return {linhas:out,total};
 }
 async function read(file){
  if(/\.zip$/i.test(file.name))throw Error('Abra o ZIP e escolha o template-vera.xlsx que está dentro dele. Se veio em partes, ele está na última.');
  if(file.size>60000000)throw Error('Arquivo grande demais. Escolha só o template-vera.xlsx.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(/\.csv$/i.test(file.name)){let text=new TextDecoder().decode(bytes);if(text.includes('\ufffd'))text=new TextDecoder('windows-1252').decode(bytes);return lines([{name:'csv',rows:csv(text.replace(/^\uFEFF/,''))}]);}
  if(!window.fflate)await script('vendor/fflate.js');
  return lines(sheets(bytes));
 }
 // O campo mostra a hora do Acre, seja qual for o fuso do computador.
 const acre=date=>new Date(date-5*3600000).toISOString().slice(0,16);
 function busy(on){for(const node of $('marcoInicial').querySelectorAll('button,input'))node.disabled=on;if(!on)$('marcoGravar').disabled=!checked;}
 function reset(){checked=null;$('marcoGravar').disabled=true;$('marcoPrevia').innerHTML='';}
 async function preview(){
  const status=$('marcoStatus'),file=$('marcoArquivo').files[0],when=$('marcoQuando').value;reset();
  if(!when){status.textContent='Informe a data e a hora da última extração.';return;}
  busy(true);status.textContent=file?'Lendo a planilha e conferindo com a base…':'Conferindo a base como estava nessa hora…';
  try{
   const sheet=file?await read(file):null,body={takenAt:new Date(when+':00-05:00').toISOString(),...(sheet&&{linhas:sheet.linhas,arquivo:file.name,...(sheet.aceitas&&{aceitas:true})})},r=await api('/inicial/previa',body);
   checked={...body,total:r.total};
   const items=[
    [fmt(r.total),'árvores já enviadas ao VERA ('+fmt(r.baseVera)+' da base VERA e '+fmt(r.campo)+' do campo)'],
    [fmt(r.novas),'árvores para a próxima extração'],
    ...(r.origem==='vera'&&r.aReenviar?.length?[[fmt(r.aReenviar.length),'dessas já estavam no app nessa data e o VERA não tem: voltam a sair']]:[]),
    ...(r.repetidasNoArquivo?[[fmt(r.repetidasNoArquivo),'linhas repetem uma árvore que já está no arquivo']]:[]),
    ...(r.chegaramDepois?[[fmt(r.chegaramDepois),'dessas novas foram cadastradas antes da extração, mas só chegaram depois dela']]:[]),
    ...(r.alteradas?[[fmt(r.alteradas),'já enviadas mudaram depois e ficam na lista à parte']]:[]),
    ...(r.naoEncontradas?[[fmt(r.naoEncontradas),'linhas da planilha sem árvore correspondente na base: '+r.exemplos.slice(0,5).map(e=>'poste '+(e.poste||'sem ID')).join(', ')]]:[]),
    ...(r.foraDoParque?[[fmt(r.foraDoParque),'foram enviadas e hoje não estão mais no parque']]:[])
   ];
   $('marcoPrevia').innerHTML='<ul>'+items.map(([n,text])=>'<li><strong>'+n+'</strong> '+esc(text)+'</li>').join('')+'</ul>'+(!sheet?'<p class="small">Sem o arquivo, a conta usa tudo o que estava no parque nessa hora. Se a extração teve filtro ou período, escolha o arquivo.</p>':'')+(!sheet&&r.mesmoDia?.length?'<details open><summary>'+plural(r.mesmoDia.length,'árvore chegou ao app no dia da extração','árvores chegaram ao app no dia da extração')+'</summary><ul>'+r.mesmoDia.map(t=>'<li>'+esc(stamp(t.chegou))+' · '+esc(t.especie||'Árvore')+' · poste '+esc(t.poste||'sem ID')+' · '+esc(t.alimentador)+' · '+(t.enviada?'conta como já enviada':'conta como nova')+'</li>').join('')+'</ul></details>':!sheet?'<p class="small">Nenhuma árvore nova chegou ao app no dia da extração, então a hora exata não muda a conta.</p>':'')+(r.baseMudou&&!sheet?'<p class="small">A base VERA foi trocada depois dessa data. Prefira conferir pelo arquivo.</p>':'');
   status.textContent='Confira os números antes de gravar.';
  }catch(e){status.textContent=e.message;}
  finally{busy(false);}
 }
 async function saveInitial(){
  if(!checked)return;busy(true);$('marcoStatus').textContent='Gravando o marco inicial…';
  try{await api('/inicial',checked);reset();$('marcoStatus').textContent='';$('exportStatus').textContent='Marco inicial gravado. A próxima extração leva só as árvores novas.';await refresh();}
  catch(e){$('marcoStatus').textContent=e.message;}
  finally{busy(false);}
 }
 async function undo(id){
  const marco=marcos.find(m=>m.id===id);
  if(!marco||!confirm('Desfazer '+(marco.kind==='inicial'?'o marco inicial':'a extração')+' de '+stamp(marco.takenAt)+'? As '+fmt(marco.total)+' árvores voltam a sair como novas. Faça isso só se elas não foram carregadas no VERA.'))return;
  try{await api('/desfazer',{id});$('exportStatus').textContent='Extração desfeita.';await refresh();}catch(e){$('exportStatus').textContent=e.message;}
 }
 const csvCell=value=>{let text=typeof value==='number'?String(value).replace('.',','):String(value??'');if(typeof value!=='number'&&/^[=+\-@]/.test(text))text="'"+text;return /[;"\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;};
 const csvText=rows=>'\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
 async function changed(download){
  const status=$('exportStatus');status.textContent='Comparando as árvores já enviadas com a base de hoje…';
  try{
   const {total,arvores}=await api('/alteradas');
   if(!total){status.textContent='Nenhuma árvore já enviada mudou depois.';return;}
   const rows=arvores.flatMap(t=>t.campos.map(c=>[t.treeId,t.poste,t.alimentador,nome(t.especie),c.campo,...(c.campo==='Espécie'?[nome(c.antes),nome(c.agora)]:[c.antes,c.agora])]));
   download(new Blob([csvText([['ID DA ARVORE','POSTE','ALIMENTADOR','ESPECIE','CAMPO','COMO FOI AO VERA','COMO ESTA HOJE'],...rows])],{type:'text/csv;charset=utf-8'}),'arbora-vera-atualizacoes-'+acre(Date.now()).slice(0,10)+'.csv');
   status.textContent=plural(total,'árvore já enviada mudou depois. A lista foi baixada.','árvores já enviadas mudaram depois. A lista foi baixada.');
  }catch(e){status.textContent=e.message;}
 }
 function start({download,redownload}){
  $('exportWhich').onchange=()=>{$('exportWhich').dataset.touched='1';previews(Number($('exportPreviasLabel').dataset.total)||0);};
  $('marcoArquivo').onchange=()=>{reset();const file=$('marcoArquivo').files[0];if(file?.lastModified)$('marcoQuando').value=acre(file.lastModified);$('marcoStatus').textContent=file?'A data veio do arquivo. Corrija se a extração foi em outra hora.':'';};
  $('marcoQuando').oninput=reset;
  $('marcoConferir').onclick=()=>void preview();$('marcoGravar').onclick=()=>void saveInitial();$('marcoAlteradas').onclick=()=>void changed(download);
  $('marcosLista').onclick=e=>{const again=e.target.closest('[data-marco-baixar]'),remove=e.target.closest('[data-marco-desfazer]');if(again){const marco=marcos.find(m=>m.id===again.dataset.marcoBaixar);redownload({path:base+'/arquivo?id='+encodeURIComponent(marco.id),unit:marco.unit,filename:'arbora-template-vera-novas-'+marco.unit+'-'+acre(Date.parse(marco.takenAt)).slice(0,10)+'-copia'});}else if(remove)void undo(remove.dataset.marcoDesfazer);};
  const show=()=>{if(!seen){seen=true;void count();}};
  if(typeof IntersectionObserver==='function'){const observer=new IntersectionObserver(items=>{if(items.some(i=>i.isIntersecting)){observer.disconnect();show();}});observer.observe($('exportacao-vera'));}else show();
  window.addEventListener('campo-control-logout',()=>{serial++;marcos=[];published=false;reset();paint();});
 }
 return {start,refresh,isNew,register,repeated,csvText,lines,path:query=>base+'/novas?'+query+($('exportPrevias').checked?'':'&previas=0')};
})();
