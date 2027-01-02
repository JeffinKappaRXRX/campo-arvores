'use strict';
// Template do VERA: completa o que dá para completar, confere linha a linha e separa o que ainda não foi.
// Por que existe: em 17/12/2026 as 384 árvores com hora junto da data saíram com DATA em branco e nenhuma entrou no VERA.
(root=>{
 const COLUNAS=['ID','ESPECIE','LONGITUDE','LATITUDE','ALTURA','DATA','POSTE','DT BT','DT MT','DT AT','FOTO','AREA','DAP','ACESSO','EQUIPE','OBSERVACAO','ALIMENTADOR'];
 // Mesma sequência das observações que o VERA já aceitou.
 const NA_OBSERVACAO=['ID DA ARVORE','NECESSITA DE PODA?','POSICAO EM RELACAO A REDE','ARVORE EM PROJECAO?','PODA AGRUPADA?','LOCAL DA ARVORE'];
 const PEDIR=['treeId','poda','position','projection','grouped','treeSite','mt','bt','at','photoLink'];
 const ALTURA_MAX=45,DAP_MAX=300;
 const texto=v=>String(v??'').trim();
 const numero=v=>{const t=texto(v).replace(/^="?|"$/g,'').replace(',','.');return t!==''&&Number.isFinite(Number(t))?Number(t):null;};
 const chave=v=>texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 const poste=v=>{const d=texto(v).replace(/^226\s*-\s*/,'').replace(/\.0+$/,'');return /^\d{1,20}$/.test(d)?d.replace(/^0+/,''):'';};
 const idBase=v=>texto(v).replace(/^vera-/,'');
 // dd/mm/aaaa, com ou sem hora, ou ISO. Nunca devolve hora.
 function data(v){
  const t=texto(v);let m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D.*)?$/.exec(t),a,b,c;
  if(m)[c,b,a]=[m[1],m[2],m[3]];
  else if((m=/^(\d{4})-(\d{2})-(\d{2})(?:T(.+))?$/.exec(t))){
   [a,b,c]=[m[1],m[2],m[3]];
   if(m[4]&&/(Z|[+-]\d{2}:?\d{2})$/.test(m[4])&&!/^00:00(:00(\.0+)?)?Z$/.test(m[4])){const d=new Date(Date.parse(t)-5*3600000);if(!Number.isFinite(d.getTime()))return '';[a,b,c]=d.toISOString().slice(0,10).split('-');}
  }else return '';
  const iso=a+'-'+String(b).padStart(2,'0')+'-'+String(c).padStart(2,'0'),d=new Date(iso+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso?iso.split('-').reverse().join('/'):'';
 }
 const noAcre=(lat,lon)=>lat!==null&&lon!==null&&lat>=-11.3&&lat<=-7&&lon>=-74.1&&lon<=-66.5;
 const mediana=l=>{if(!l.length)return null;const s=[...l].sort((a,b)=>a-b);return Math.round(s[Math.floor(s.length/2)]*10)/10;};
 // Só dados simples: o mesmo contexto serve à tela e ao worker do ZIP.
 function contexto(arvores,podas,especie=v=>v){
  const datas={},atualizadas={},postes={},alturas={},daps={},todasA=[],todosD=[];
  for(const row of podas||[]){const p=poste(row?.[0]);if(p&&!postes[p]&&noAcre(numero(row[8]),numero(row[9])))postes[p]=[numero(row[8]),numero(row[9]),texto(row[1])];}
  for(const t of arvores||[]){
   const d=data(t.data);if(d)datas[idBase(t.id)]=d;if(d&&t.remedida)atualizadas[idBase(t.id)]=d;
   const p=poste(t.poste);if(p&&t.alimentador){if(!postes[p])postes[p]=[numero(t.lat),numero(t.lon),texto(t.alimentador)];else if(!postes[p][2])postes[p][2]=texto(t.alimentador);}
   const e=chave(especie(t.especies)),h=numero(t.altura??t.raw?.height),dap=numero(t.dap);
   if(h>0&&h<=ALTURA_MAX){(alturas[e]||=[]).push(h);todasA.push(h);}
   if(dap>1&&dap<=DAP_MAX){(daps[e]||=[]).push(dap);todosD.push(dap);}
  }
  const resumo=(o,geral)=>{const r={'*':mediana(geral)};for(const k in o)if(o[k].length>=5)r[k]=mediana(o[k]);return r;};
  return {datas,atualizadas,postes,alturas:resumo(alturas,todasA),daps:resumo(daps,todosD)};
 }
 // Devolve a linha completa, o que foi preenchido e o que ainda impede o envio.
 function completar(headers,row,id,ctx){
  const at=nome=>headers.indexOf(nome),pega=nome=>at(nome)<0?'':row[at(nome)],out=row.slice(),feito=[],falta=[],estimado=[];
  const poe=(nome,v)=>{if(at(nome)>=0)out[at(nome)]=v;};
  const base=idBase(pega('ID DA ARVORE')||id),p=poste(pega('POSTE')),info=p&&ctx?.postes?.[p]||null,especie=chave(pega('ESPECIE'));
  let d=data(pega('DATA'));if(!d&&ctx?.datas?.[base]){d=ctx.datas[base];feito.push('data');}
  // Distância remedida em campo: vale a data da atualização, não a do levantamento antigo.
  if(ctx?.atualizadas?.[base])d=ctx.atualizadas[base];
  if(d)poe('DATA',d);else falta.push('sem data do levantamento');
  let lat=numero(pega('LATITUDE')),lon=numero(pega('LONGITUDE'));
  if((lat===null||lon===null)&&info&&noAcre(info[0],info[1])){[lat,lon]=info;poe('LATITUDE',lat);poe('LONGITUDE',lon);feito.push('coordenada do poste');estimado.push('COORDENADA DO POSTE');}
  if(lat===null||lon===null)falta.push('sem coordenada');else if(!noAcre(lat,lon))falta.push('coordenada fora do Acre');
  if(!p)falta.push('sem ID do poste');
  if(!texto(pega('ALIMENTADOR'))){if(info?.[2]){poe('ALIMENTADOR',info[2]);feito.push('alimentador');}else falta.push('sem alimentador');}
  const h=numero(pega('ALTURA'));
  if(h===null||h<=0){const e=ctx?.alturas?.[especie]??ctx?.alturas?.['*'];if(e){poe('ALTURA',e);feito.push('altura estimada');estimado.push('ALTURA');}else falta.push('sem altura');}
  else if(h>ALTURA_MAX)falta.push('altura de '+h+' m fora da faixa');
  const dap=numero(pega('DAP'));
  if(dap===null||dap<=1){const e=ctx?.daps?.[especie]??ctx?.daps?.['*'];if(e){poe('DAP',e);feito.push('DAP estimado');estimado.push('DAP');}else falta.push('sem DAP');}
  else if(dap>DAP_MAX)falta.push('DAP de '+dap+' cm fora da faixa');
  const dist=['BT','MT','AT'].map(r=>numero(pega('DT '+r)));
  if(dist.every(v=>v===null))falta.push('sem nenhuma distância da rede');
  else ['BT','MT','AT'].forEach((r,i)=>{if(dist[i]===null&&/^sim$/i.test(texto(pega('REDE '+r+' PRESENTE'))))falta.push('rede '+r+' presente sem distância');});
  if(estimado.length&&at('OBSERVACAO')>=0){const marca='ESTIMADO: '+estimado.join(', '),nota=texto(out[at('OBSERVACAO')]);if(!nota.includes('ESTIMADO: '))poe('OBSERVACAO',nota?nota+' | '+marca:marca);}
  return {row:out,feito,falta,id:base,lat,lon,poste:p};
 }
 function observacao(headers,row){
  const v=n=>{const i=headers.indexOf(n);return i<0?'':texto(row[i]);},partes=NA_OBSERVACAO.filter(n=>headers.includes(n)).map(n=>n+': '+v(n)),nota=v('OBSERVACAO').replace(/\s*[\r\n]+\s*/g,' ');
  return [nota,...partes].filter(Boolean).join(' | ');
 }
 function lerRelatorio(text,lerCsv){
  const [cab,...linhas]=lerCsv(text.replace(/^\uFEFF/,'')),k=(cab||[]).map(chave),i=n=>k.indexOf(n),obs=i('OBSERVACAO'),la=i('LATITUDE'),lo=i('LONGITUDE'),po=i('POSTE');
  if(obs<0||la<0||po<0)throw Error('Este não parece o Relatório Diário de Árvores do VERA. Use o CSV exportado do VERA.');
  const ids=new Set(),pontos=new Map();let total=0,semId=0;
  for(const l of linhas){if(l.length<k.length-2)continue;total++;
   const m=/ID DA ARVORE:\s*([^|]+)/i.exec(l[obs]||'');if(m)ids.add(idBase(m[1]));else semId++;
   const p=poste(l[po]),lat=numero(l[la]),lon=numero(l[lo]);if(p&&lat!==null){if(!pontos.has(p))pontos.set(p,[]);pontos.get(p).push([lat,lon]);}}
  if(!ids.size)throw Error('Nenhum ID do ÁRBORA na coluna Observação deste relatório.');
  return {ids,pontos,total,semId};
 }
 // linhas: [{id,values}] do pacote da API. Nada é descartado calado: tudo cai em prontas, pendentes, repetidas ou prévias.
 // Ficha do Street View só conta como conferida se alguém da equipe a atualizou e ela tem foto própria: correção feita na Gestão não é conferência em campo.
 const previasDaRua=trees=>(trees||[]).filter(t=>/^sv_/.test(String(t.id))&&(t.levantamento==='Street View (prévia)'||!t.photoAsset)).map(t=>String(t.id));
 // foraPrevias: IDs das prévias do Street View que ficam para depois da conferência em campo.
 function separar(headers,linhas,relatorio,ctx,foraPrevias=new Set()){
  const pontos=[...relatorio.pontos].flatMap(([p,l])=>l.map(([a,b])=>[a,b,p])),prontas=[],pendentes=[],repetidas=[],previas=[],preenchidos={},motivos={};let foram=0;
  for(const linha of linhas){
   const r=completar(headers,linha.values,linha.id,ctx);
   if(relatorio.ids.has(r.id)||relatorio.ids.has(idBase(linha.id))){foram++;continue;}
   const v=n=>{const i=headers.indexOf(n);return i<0?'':r.row[i];};
   const final=COLUNAS.map(n=>n==='OBSERVACAO'?observacao(headers,r.row):v(n));
   if(foraPrevias.has(linha.id)||foraPrevias.has(r.id)){previas.push(['Street View, sem conferência em campo',r.id,...final]);continue;}
   const igual=r.lat===null?null:pontos.find(([a,b])=>Math.hypot((a-r.lat)*110540,(b-r.lon)*109600)<1);
   if(r.falta.length){for(const f of r.falta)motivos[f]=(motivos[f]||0)+1;pendentes.push([r.falta.join('; '),r.id,...final]);}
   else if(igual)repetidas.push([(igual[2]===r.poste?'mesmo poste':'outro poste ('+igual[2]+')')+' e menos de 1 m de uma árvore que já está no VERA',r.id,...final]);
   else{prontas.push(final);for(const f of r.feito)preenchidos[f]=(preenchidos[f]||0)+1;}
  }
  return {prontas,pendentes,repetidas,previas,foram,preenchidos,motivos};
 }
 const celula=v=>{let t=texto(v);if(typeof v!=='number'&&/^[=+@]|^-(?!\d)/.test(t))t="'"+t;return /[;"\r\n]/.test(t)?'"'+t.replaceAll('"','""')+'"':t;};
 const csv=(headers,rows)=>'\uFEFF'+[headers,...rows].map(l=>l.map(celula).join(';')).join('\r\n')+'\r\n';
 const api={COLUNAS,PEDIR,data,contexto,completar,observacao,lerRelatorio,separar,previasDaRua,csv};
 root.CampoVeraTemplate=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:self);
