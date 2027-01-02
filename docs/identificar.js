'use strict';
// Árvores do Street View que ainda estão sem espécie: abre a imagem, recebe o nome e grava na base central.
(root=>{
 const PROVAVEL='Espécie provável pela imagem, confirmar em campo.',SEM='Sem árvore no poste pela imagem, avaliar exclusão.';
 const FILA=/\s*Falta espécie: [^.]*\./g,INTERNOS=['sharedVersion','sharedDeleted','deletionRequest','sharedUpdatedAt','sharedActor','lastInspector','createdBy'];
 const ABAS=[['isolada','Árvore isolada'],['conferir','Conferir se há árvore'],['mata','Mata'],['drive','Foto do Drive'],['sem','Marcadas sem árvore'],['repetida','Possíveis repetidas']];
 // Frases que pedem avaliação de exclusão (sem árvore no poste ou repetida). Saem quando a árvore é mantida.
 const MARCA=/\s*[^.]*avaliar exclusão[^.]*\./g,OUTRA=/(?:repetição|touceira) do registro (sv_\w+)/;
 const marcada=t=>!!t&&!t.sharedDeleted&&String(t.id).startsWith('sv_')&&/avaliar exclusão/.test(String(t.note||''));
 const pendente=t=>!!t&&!t.sharedDeleted&&String(t.id).startsWith('sv_')&&/^(|N[AÃ]O ESPECIFICAD[AO])$/i.test(String(t.species||'').trim());
 function aba(t){
  const n=String(t.note||'');
  return /avaliar exclusão/.test(n)?(OUTRA.test(n)?'repetida':'sem'):/Falta espécie: árvore isolada/.test(n)?'isolada':/Falta espécie: conferir/.test(n)?'conferir':/Falta espécie: ver pela foto/.test(n)||!root.CampoRuaArvore?.camera(t)?'drive':'mata';
 }
 const limpa=t=>{const r={...t};for(const k of INTERNOS)delete r[k];return r;};
 const junta=(n,x)=>(n.trim()+' '+x).trim();
 function comEspecie(t,nome,certeza){
  const r=limpa(t);r.species=nome;r.note=String(t.note||'').replace(MARCA,'').replace(FILA,'').replace(PROVAVEL,'').replace(/ {2,}/g,' ').trim();
  if(!certeza)r.note=junta(r.note,PROVAVEL);return r;
 }
 function marcaSem(t,sim){const r=limpa(t);r.note=String(t.note||'').replace(MARCA,'').replace(/ {2,}/g,' ').trim();if(sim)r.note=junta(r.note,SEM);return r;}
 // Duas viram uma: fica a pior situação das duas (mais alta, mais perto da rede).
 const AGRUPADA=/\s*Poda agrupada: [^.]*\./g;
 function une(fica,sai,nome){
  const r=limpa(fica),n=v=>v===''||v===null||v===undefined||!Number.isFinite(Number(v))?null:Number(v);if(nome)r.species=nome;
  if(n(sai.height)!==null&&n(sai.height)>(n(r.height)??0))r.height=String(sai.height);
  for(const [rede,d] of [['mt','mtDistance'],['bt','btDistance']])if(fica[rede]&&sai[rede]&&n(sai[d])!==null&&(n(r[d])===null||n(sai[d])<n(r[d])))r[d]=String(sai[d]);
  if(sai.poda==='sim')r.poda='sim';
  return r;
 }
 // A mesma árvore cadastrada duas vezes: o nome escolhido corrige o registro que fica.
 function mesma(fica,sai,nome,certeza){const r=une(fica,sai,nome);if(nome){r.note=String(r.note||'').replace(FILA,'').replace(PROVAVEL,'').replace(/ {2,}/g,' ').trim();if(!certeza)r.note=junta(r.note,PROVAVEL);}return r;}
 function agrupa(fica,sai,troncos,nome){
  const r=une(fica,sai,nome);r.grouped='sim';
  r.note=junta(String(r.note||'').replace(AGRUPADA,'').trim(),'Poda agrupada: '+troncos+' troncos contados pela imagem, conferir em campo.');return r;
 }
 const mun=t=>String(t.municipality||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 const google=t=>{const c=root.CampoRuaArvore.camera(t);return c?root.CampoRuaArvore.google(c):'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+t.lat+','+t.lon;};
 const naTela=t=>pendente(t)||marcada(t),parceira=t=>OUTRA.exec(String(t?.note||''))?.[1]||null;
 root.CampoIdentificar={pendente,marcada,naTela,parceira,agrupa,mesma,aba,comEspecie,marcaSem,mun};
 if(typeof module!=='undefined')module.exports=root.CampoIdentificar;
 if(typeof document==='undefined'||!document.getElementById('tela'))return;

 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const pedida=new URLSearchParams(location.search).get('lista');
 let arvores=new Map(),todas=new Map(),atual=ABAS.some(a=>a[0]===pedida)?pedida:'isolada',aberta=null,feitas=0,salvando=false;
 const api=async(u,o)=>{const r=await fetch(u,o),j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Erro '+r.status);return j;};
 async function carregar(){
  const s=await api('/api/auth/status');
  if(!s.admin){$('aviso').textContent='Entre primeiro na Gestão com a conta de administrador e depois abra esta tela de novo.';return;}
  let after=0;for(let i=0;i<500;i++){const d=await api('/api/shared/changes?after='+after),itens=d.items||d.changes||[];for(const x of itens){const t=x.tree||x;if(t.sharedDeleted)todas.delete(t.id);else todas.set(t.id,{id:t.id,lat:Number(t.lat),lon:Number(t.lon),species:t.species,pole:t.pole,height:t.height,cam:root.CampoRuaArvore.camera(t),inteira:t});if(naTela(t))arvores.set(t.id,t);else arvores.delete(t.id);}const n=d.next??d.cursor??d.nextAfter??d.after;if(!itens.length||n===undefined||n===after)break;after=n;}
  $('tela').hidden=false;filtros();desenha();
 }
 const daAba=()=>[...arvores.values()].filter(t=>aba(t)===atual);
 const visiveis=()=>{const m=$('municipio').value,f=$('alimentador').value,b=$('busca').value.trim();return daAba().filter(t=>(!m||mun(t)===m)&&(!f||t.feeder===f)&&(!b||String(t.pole).includes(b))).sort((x,y)=>mun(x).localeCompare(mun(y))||String(x.feeder).localeCompare(String(y.feeder))||String(x.pole).localeCompare(String(y.pole)));};
 function opcoes(id,valores){const s=$(id),v=s.value;s.replaceChildren(new Option('Todos',''),...valores.map(x=>new Option(x,x)));if(valores.includes(v))s.value=v;}
 function filtros(){const l=daAba();opcoes('municipio',[...new Set(l.map(mun))].filter(Boolean).sort());const m=$('municipio').value;opcoes('alimentador',[...new Set(l.filter(t=>!m||mun(t)===m).map(t=>t.feeder))].filter(Boolean).sort());}
 function desenha(){
  $('aviso').textContent='Faltam '+[...arvores.values()].filter(t=>pendente(t)&&!marcada(t)).length+' árvores.'+(feitas?' Você já resolveu '+feitas+' agora.':'');
  $('abas').replaceChildren(...ABAS.map(([k,n])=>{const b=el('button',n+' ('+[...arvores.values()].filter(t=>aba(t)===k).length+')');b.type='button';b.setAttribute('aria-pressed',String(k===atual));b.onclick=()=>{atual=k;aberta=null;$('municipio').value='';$('alimentador').value='';filtros();desenha();};return b;}));
  const l=visiveis();if(!l.some(t=>t.id===aberta))aberta=l[0]?.id||null;
  $('lista').replaceChildren(...(l.length?l.map(t=>{const b=el('button','Poste '+t.pole);b.type='button';b.append(el('small',[t.feeder,mun(t),t.height+' m'].join(' · ')));b.setAttribute('aria-current',String(t.id===aberta));b.onclick=()=>{aberta=t.id;desenha();};return b;}):[el('p','Nenhuma árvore nesta lista.')]));
  $('lista').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});ficha();
 }
 function proxima(){const l=visiveis(),i=l.findIndex(t=>t.id===aberta);return (l[i+1]||l[i-1])?.id||null;}
 // Reposicionar não tira a árvore da tela: depois do ponto certo ainda falta o nome.
 async function mudaPonto(t,muda,nome){
  if(salvando)return 'aguarde o salvamento anterior.';salvando=true;
  try{
   const d=await api('/api/shared/admin/import',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows:[{record:muda(limpa(t)),baseVersion:t.sharedVersion,operationId:crypto.randomUUID()}]})}),r=d.results?.[0];
   if(!r?.ok||!r.tree)throw Error(r?.error||'A árvore mudou em outro aparelho. Recarregue a página.');
   if(naTela(r.tree))arvores.set(t.id,r.tree);else arvores.delete(t.id);todas.set(t.id,{id:t.id,lat:Number(r.tree.lat),lon:Number(r.tree.lon),species:r.tree.species,pole:r.tree.pole,height:r.tree.height,cam:root.CampoRuaArvore.camera(r.tree),inteira:r.tree});
   salvando=false;desenha();const e=$('especie');if(e&&aberta===t.id)e.value=nome;$('estado').textContent='Ponto reposicionado. Agora escolha a espécie.';return '';
  }catch(e){salvando=false;return e.message;}
 }
 async function grava(t,record,msg){
  if(salvando)return;salvando=true;for(const b of $('ficha').querySelectorAll('button'))b.disabled=true;
  const seguinte=proxima();
  try{
   const d=await api('/api/shared/admin/import',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows:[{record,baseVersion:t.sharedVersion,operationId:crypto.randomUUID()}]})}),r=d.results?.[0];
   if(!r?.ok||!r.tree)throw Error(r?.error||'A árvore mudou em outro aparelho. Recarregue a página.');
   if(naTela(r.tree))arvores.set(t.id,r.tree);else arvores.delete(t.id);feitas++;aberta=seguinte;salvando=false;filtros();desenha();$('aviso').textContent+=' '+msg;
  }catch(e){salvando=false;for(const b of $('ficha').querySelectorAll('button'))b.disabled=false;$('estado').textContent='Não salvou: '+e.message;}
 }
 // Exclusão direta, só do que está marcado e só depois do "sim" da pessoa. O registro fica guardado na base como excluído.
 async function apaga(t){
  const {record:r}=await api('/api/control/tree?id='+encodeURIComponent(t.id));if(r.sharedVersion!==t.sharedVersion)throw Error('A árvore mudou em outro aparelho. Recarregue a página.');
  const d=await api('/api/admin/universe/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({records:[{id:t.id,version:r.updatedAt,archiveVersion:r.archiveVersion,sharedVersion:r.sharedVersion,sharedDataVersion:r.sharedDataVersion,labelRevision:r.adminLabelRevision}]})});
  if(!d.deletedIds?.includes(t.id))throw Error('Exclusão não confirmada. Recarregue a página e confira.');
  arvores.delete(t.id);todas.delete(t.id);
 }
 async function resolve(acao,msg,falhou){
  salvando=true;for(const b of $('ficha').querySelectorAll('button'))b.disabled=true;const seguinte=proxima();
  try{await acao();feitas++;aberta=seguinte;salvando=false;filtros();desenha();$('aviso').textContent+=' '+msg;}
  catch(e){salvando=false;for(const b of $('ficha').querySelectorAll('button'))b.disabled=false;$('estado').textContent=falhou+e.message;}
 }
 function exclui(t){
  if(salvando||!marcada(t)||!confirm('Excluir do ÁRBORA o registro '+t.id+' (poste '+t.pole+')?'))return;
  return resolve(()=>apaga(t),'Poste '+t.pole+': registro excluído.','Não excluiu: ');
 }
 // Primeiro grava a que fica, depois exclui a que sobrou: se algo falhar no meio, nenhuma árvore se perde.
 function unifica(t,muda,pergunta,msg){
  const o=todas.get(parceira(t))?.inteira;if(salvando||!marcada(t)||!o||!confirm(pergunta(o)))return;
  return resolve(async()=>{
   const d=await api('/api/shared/admin/import',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows:[{record:muda(o),baseVersion:o.sharedVersion,operationId:crypto.randomUUID()}]})}),r=d.results?.[0];
   if(!r?.ok||!r.tree)throw Error(r?.error||'A árvore mudou em outro aparelho. Recarregue a página.');
   Object.assign(todas.get(o.id),{species:r.tree.species,height:r.tree.height,inteira:r.tree});if(naTela(r.tree))arvores.set(o.id,r.tree);else arvores.delete(o.id);
   await apaga(t);
  },'Poste '+t.pole+': '+msg,'Não terminou: ');
 }
 function juntar(t,troncos,nome){
  const n=Number(troncos);if(!Number.isInteger(n)||n<2||n>200){$('estado').textContent='Informe quantos troncos tem o grupo (2 ou mais).';$('troncos').focus();return;}
  return unifica(t,o=>agrupa(o,t,n,nome),o=>'Juntar as duas numa poda agrupada de '+n+' troncos, como '+(nome||o.species||'sem espécie')+'? Fica um registro só.','agrupada com '+n+' troncos.');
 }
 const ehMesma=(t,nome,certeza)=>unifica(t,o=>mesma(o,t,nome,certeza),o=>'É a mesma árvore? Fica um registro só, como '+(nome||o.species||'sem espécie')+(nome&&o.species&&nome!==o.species?' (hoje está '+o.species+')':'')+'.','ficou um registro só.');
 // Lado a lado: a marcada e a que já estava cadastrada, com os dois pontos no satélite.
 let mapa=null;
 function compara(t,foto){
  const o=todas.get(parceira(t)),box=el('div','','id-par'),lado=(titulo,quadro)=>{const d=el('div');d.append(el('strong',titulo),quadro);return d;},fala=x=>(x.species||'sem espécie')+', '+x.height+' m';
  box.append(lado('Esta, que pode ser repetida: '+fala(t),foto));
  if(!o){box.append(el('p','A outra árvore não está mais na base.'));return box;}
  box.append(lado('Já cadastrada: '+fala(o),o.cam?root.CampoRuaArvore.painel(o.cam):el('p','Sem imagem da rua.')));
  const m=el('div','','id-mapa');box.append(m);setTimeout(()=>{if(!m.isConnected)return;const L=root.L;mapa=L.map(m).setView([(t.lat+o.lat)/2,(t.lon+o.lon)/2],20);L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',{maxZoom:22,maxNativeZoom:20,attribution:'© Google'}).addTo(mapa);for(const [x,cor,n] of [[t,'#ffb300','Esta'],[o,'#176348','Já cadastrada']])L.circleMarker([x.lat,x.lon],{radius:8,color:'#fff',weight:2,fillColor:cor,fillOpacity:1}).bindTooltip(n,{permanent:true,direction:'top'}).addTo(mapa);},60);
  return box;
 }
 function ficha(){
  mapa?.remove();mapa=null;
  const f=$('ficha'),t=arvores.get(aberta);if(!t){f.replaceChildren(el('p','Escolha uma lista acima.'));return;}
  const c=root.CampoRuaArvore.camera(t);let foto;
  if(c)foto=root.CampoRuaArvore.painel(c);else{foto=el('iframe');foto.title='Street View no poste';foto.src='https://www.google.com/maps?layer=c&cbll='+t.lat+','+t.lon+'&cbp=11,0,0,0,0&output=svembed';}
  const links=el('div','','id-botoes');if(!c){const a=el('a','Abrir no Google ↗','button-link');a.href=google(t);a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
  if(/^https:\/\/drive\.google\.com\//.test(t.photoReference||'')){const a=el('a','Foto do levantamento (Drive) ↗','button-link');a.href=t.photoReference;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
  const campo=el('label','Espécie','id-especie'),nome=el('input');nome.id='especie';nome.placeholder='Digite e escolha na lista';if(!pendente(t)&&!parceira(t))nome.value=root.CampoEspecies.nome(t.species);if(marcada(t)&&parceira(t))nome.placeholder='Vazio mantém o nome da já cadastrada';campo.append(nome);root.CampoEspecies.ligarCampo(nome);
  const rap=el('div','','id-rapidas');for(const n of ['MANGUEIRA','FICUS','EMBAUBA','PALMEIRA','ALBIZIA','JAMBOLAO','SERINGUEIRA','INGA','GOIABEIRA','TREPADEIRA'])if(root.CampoEspecies.CATALOGO.includes(n)){const b=el('button',n);b.type='button';b.onclick=()=>{nome.value=n;};rap.append(b);}
  const mais=el('div','','id-rapidas'),pn=el('button','🌿 Identificar pelo Pl@ntNet'),rp=el('button','📍 Reposicionar'),sub=root.CampoIdentificarSub;pn.type=rp.type='button';mais.append(pn,rp);
  const quadro=foto.querySelector('iframe')||foto,usar=n=>{nome.value=n;nome.focus();},rua=sub.telaCheia(foto,quadro,usar);
  pn.onclick=()=>sub.plantnet({frame:quadro,usar});
  rp.onclick=()=>sub.reposicionar({t,outras:[...todas.values()].filter(o=>o.id!==t.id),salvar:muda=>mudaPonto(t,muda,nome.value)});
  const cert=el('label','','id-certeza'),ck=el('input');ck.type='checkbox';cert.append(ck,document.createTextNode('Tenho certeza (sem marcar, fica como provável, confirmar em campo)'));
  const bot=el('div','','id-botoes'),ok=el('button','Salvar e ir para a próxima','primary'),sem=el('button',marcada(t)?(aba(t)==='repetida'?'É outra árvore, manter as duas':'Tem árvore sim, manter'):'Não tem árvore neste poste'),fora=el('button',aba(t)==='repetida'?(todas.has(parceira(t))?'É a mesma, deixar uma só':'Excluir esta'):'Não tem árvore, excluir','danger'),pula=el('button','Pular');
  for(const b of [ok,sem,fora,pula])b.type='button';fora.onclick=()=>{if(!todas.has(parceira(t)))return void exclui(t);const n=escolhido();if(n!==null)void ehMesma(t,n,ck.checked);};
  const estado=el('p');estado.id='estado';estado.setAttribute('role','status');
  ok.onclick=()=>{const r=root.CampoEspecies.resolver(nome.value);if(r.situacao!=='ok'||!root.CampoEspecies.CATALOGO.includes(r.nome)){estado.textContent='Escolha um nome da lista do VERA.';nome.focus();return;}grava(t,comEspecie(t,r.nome,ck.checked),'Poste '+t.pole+': '+r.nome+' salvo.');};
  sem.onclick=()=>{const s=!marcada(t);grava(t,marcaSem(t,s),'Poste '+t.pole+(s?' marcado sem árvore. Nada foi apagado.':' mantido.'));};
  pula.onclick=()=>{aberta=proxima();desenha();};// Nome digitado na tela: '' mantém o da já cadastrada; null é nome fora da lista.
  const escolhido=()=>{const v=nome.value.trim();if(!v||/^N[AÃ]O ESPECIFICAD/i.test(v))return '';const e=root.CampoEspecies.resolver(v);if(e.situacao==='ok'&&root.CampoEspecies.CATALOGO.includes(e.nome))return e.nome;estado.textContent='Escolha um nome da lista do VERA ou deixe vazio para manter o da já cadastrada.';nome.focus();return null;};
  const grupo=el('div','','id-grupo');if(marcada(t)&&todas.has(parceira(t))){const q=el('input'),l=el('label','Quantos troncos no grupo?'),j=el('button','Juntar as duas numa agrupada','primary');q.id='troncos';q.type='number';q.min='2';q.max='200';q.inputMode='numeric';l.append(q);j.type='button';j.onclick=()=>{const n=escolhido();if(n!==null)void juntar(t,q.value,n);};grupo.append(l,j,el('small','Mesma espécie, copas encostadas, uma poda só.'));}
  bot.append(ok,sem,...(marcada(t)?[fora]:[]),pula);
  f.replaceChildren(el('h2','Poste '+t.pole),el('p',[t.feeder,mun(t),'altura '+t.height+' m','MT '+(t.mtDistance||'-')+' m','BT '+(t.btDistance||'-')+' m'].join(' · ')),parceira(t)&&marcada(t)?compara(t,rua):rua,links,campo,rap,mais,cert,...(grupo.childNodes.length?[grupo]:[]),bot,estado);
 }
 $('municipio').onchange=()=>{filtros();desenha();};$('alimentador').onchange=desenha;$('busca').oninput=desenha;
 $('baixar').onclick=()=>{
  const cel=v=>'"'+String(v??'').replaceAll('"','""')+'"',nomes=Object.fromEntries(ABAS),l=[['Lista','Poste','Alimentador','Município','Altura (m)','Distância MT (m)','Distância BT (m)','Latitude','Longitude','Ver no Google','Espécie']];
  for(const t of [...arvores.values()].sort((a,b)=>aba(a).localeCompare(aba(b))||mun(a).localeCompare(mun(b))))l.push([nomes[aba(t)],t.pole,t.feeder,mun(t),...[t.height,t.mtDistance,t.btDistance].map(x=>String(x??'').replace('.',',')),t.lat,t.lon,google(t),'']);
  const a=el('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+l.map(x=>x.map(cel).join(';')).join('\r\n')],{type:'text/csv'}));a.download='arvores_sem_especie.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 };
 carregar().catch(e=>{$('aviso').textContent='Não carregou: '+e.message;});
})(typeof globalThis!=='undefined'?globalThis:self);
