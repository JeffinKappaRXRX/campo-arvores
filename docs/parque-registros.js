/* Regras compartilhadas pelo parque administrativo e pela consulta gerencial. */
globalThis.CampoParqueRegistros=(()=>{
 const CAMPO='Campo (prévia)',riscoCore=globalThis.CampoRisco;
 const VERA='Base VERA';
 const filters=[['origem','Origem'],['levantamento','Levantamento'],['classe','Classe de risco'],['ano','Ano'],['trecho','Trecho'],['alimentador','Alimentador'],['especie','Espécie'],['acao','Ação sugerida'],['verificacao','Conferência pela foto'],['duplicata','Possível duplicata']];
 const species=t=>String(t.especies||'').split(',').map(s=>s.trim()).filter(Boolean);
 function matches(tree,values,query=''){
  for(const [key] of filters){
   const value=values[key];
   if(!value)continue;
   if(key==='classe'&&value==='CRÍTICO + ALTO'){
    if(!['CRÍTICO','ALTO'].includes(tree.classe))return false;
   }else if(key==='especie'){
    if(!species(tree).includes(value))return false;
   }else if(String(tree[key]??'')!==value)return false;
  }
  const q=query.toLocaleLowerCase('pt-BR');
  return !q||[tree.id,tree.chave,tree.alimentador,tree.especies,tree.poste,tree.vao]
   .some(value=>String(value??'').toLocaleLowerCase('pt-BR').includes(q));
 }
 function coordinates(tree){
  const number=value=>typeof value==='number'?value:
   typeof value==='string'&&value.trim()?Number(value.trim().replace(',','.')):NaN;
  const lat=number(tree.lat),lon=number(tree.lon);
  return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat!==0||lon!==0)
   ?{lat,lon}:null;
 }
 const missingCoordinates={lat:null,lon:null};
 // sv_ = prévia feita por imagem do Street View; deixa de ser prévia quando alguém da equipe atualiza a ficha.
 const levantamento=r=>/^sv_/.test(r.id)&&(!r.actor||/^administrador/i.test(r.actor))?'Street View (prévia)':'Campo';
 const baseTree=t=>({levantamento:'Base VERA',...t,...(coordinates(t)||missingCoordinates),origem:t.fonte||VERA});
 const position=t=>Number.isFinite(t.lat)&&Number.isFinite(t.lon);
 function liveTree(r,referencia){const year=Date.parse(r.createdAt),info=referencia?.alimentadores?.[r.feeder]||{},dap=Number(r.dap)>0?Number(r.dap):Number(r.circ)>0?Number(r.circ)/Math.PI:null,risco=riscoCore.calcular({altura:r.height,distMT:r.mtDistance,distBT:r.btDistance,dap,dapMedido:dap!==null,especie:r.species,alerta:r.note,verificacao:r.review?.verificacao,projecao:/proje|abaixo/i.test(r.position)?'SIM':'',clientes:info.clientes||0,trecho:info.trecho,vendaval:info.vendaval,clientesMax:referencia?.clientesMax});return {...risco,raw:r,qtd:r.count,photoAsset:r.photoAsset,conferencia:r.review,id:r.id,origem:CAMPO,levantamento:levantamento(r),ano:Number.isFinite(year)?new Date(year).getFullYear():'',especies:r.species,poste:r.pole,vao:r.span,alimentador:r.feeder,trecho:info.trecho||'',clientes:info.clientes||0,clientesEstimado:true,semReferencia:!referencia?.alimentadores?.[r.feeder],verificacao:r.review?.verificacao||'NÃO CONFERIDA',dap,origemDap:dap===null?'Sem medição':'Medido em campo',...(coordinates(r)||missingCoordinates),data:Number.isFinite(year)?new Date(year).toLocaleDateString('pt-BR',{timeZone:'America/Rio_Branco'}):'',obsFoto:r.review?.obs||r.note};}
 const originalPoint=t=>{const m=/(-?\d+[.,]\d+)\s*;\s*(-?\d+[.,]\d+)/.exec(String(t.coordOriginal||''));return m?{lat:Number(m[1].replace(',','.')),lon:Number(m[2].replace(',','.'))}:null;};
 const baseId=id=>id.startsWith('vera-')?id.slice(5):'';
 // Distância remedida em campo: o cadastro vale com a data da nova medição.
 function novaMedicao(b,r){const A=globalThis.CampoAtualizacao,d=Date.parse(r.createdAt);return A?.remedida(A.doLevantamento(b),r)&&Number.isFinite(d)?{remedida:true,data:new Date(d).toLocaleDateString('pt-BR',{timeZone:'America/Rio_Branco'}),ano:new Date(d-5*3600000).getUTCFullYear(),dataAnterior:b.data}:{};}
 function comCampo(b,t,referencia){
  const r=t.raw;
  const current={campoId:t.id,raw:r,conferencia:r.review,photoAsset:r.photoAsset,levantamento:levantamento(r),
   ...(position(t)?{lat:t.lat,lon:t.lon}:{lat:b.lat,lon:b.lon}),atualizadoEm:r.updatedAt,atualizadoPor:r.actor};
  if(r.veraPositionOnly)return {...b,...current,
   ...(r.pruningPoleChanged?{poste:t.poste}:{}),
   ...(r.review?{verificacao:r.review.verificacao,obsFoto:r.review.obs||b.obsFoto}:{})};
  const valor=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v)),distMT=r.mt&&valor(r.mtDistance)?r.mtDistance:null,distBT=r.bt&&valor(r.btDistance)?r.btDistance:null,medida=distMT!==null||distBT!==null,verificacao=r.review?.verificacao||(['NÃO CONFIRMADA','SEM PROJEÇÃO NA FOTO'].includes(b.verificacao)?'NÃO CONFERIDA':b.verificacao),original=String(b.observacao||''),texto=String(r.note||''),nota=original&&texto.startsWith(original)?texto.slice(original.length).replace(/^[\s;,.-]+/,''):texto,ano=Number(b.ano),dapNovo=t.dap!==null&&!(Number(b.dap)>0&&Math.abs(t.dap-Number(b.dap))<.06),dap=dapNovo?t.dap:b.dap,dapMedido=dapNovo||!/^(Média|Sem)/.test(b.origemDap||''),especie=r.species||(b.especieConf?'':b.especies),projecao=r.projection==='sim'?'SIM':r.projection==='nao'?'':b.projecao==='SIM'?'SIM':'',risco=riscoCore.calcular({altura:valor(r.height)?r.height:b.altura,distMT,distBT,distRede:medida?null:b.distRede,dap,dapMedido,especie,alerta:ano===2026?[b.obsFoto,nota].filter(Boolean).join('; '):nota,obsAcao:[b.obsFoto,nota,r.review?.obs].filter(Boolean).join('; '),verificacao,elevar:ano===2025,projecao,clientes:b.clientes,trecho:b.trecho,vendaval:b.vendaval,clientesMax:referencia?.clientesMax});return {...b,...risco,...current,especies:r.species||b.especies,especieConf:r.species?'':b.especieConf,dap,origemDap:dapNovo?'Medido em campo (app)':b.origemDap,...novaMedicao(b,r),poste:r.pole||b.poste,vao:r.span||b.vao,alimentador:r.feeder||b.alimentador,verificacao,obsFoto:r.review?.obs||nota||b.obsFoto};}
 function merge(base,live,mergedIds,referencia){const activeBase=base.filter(t=>!mergedIds.has('vera-'+t.id)),ids=new Set(activeBase.map(t=>t.id)),campo=new Map(live.filter(t=>ids.has(baseId(t.id))).map(t=>[baseId(t.id),t])),novas=live.filter(t=>!ids.has(baseId(t.id))),atual=activeBase.map(b=>campo.has(b.id)?comCampo(b,campo.get(b.id),referencia):b),pool=[...atual.filter(position).map(t=>({id:t.id,especies:t.especies,pontos:[{lat:Number(t.lat),lon:Number(t.lon)},originalPoint(t)].filter(Boolean)})),...novas.filter(position).map(t=>({id:t.id,especies:t.especies,pontos:[{lat:t.lat,lon:t.lon}]}))],found=riscoCore.duplicatas(novas,pool);for(const t of novas){const d=found.get(t.id);t.duplicataDe=d?.id;t.duplicataM=d?.m;t.duplicata=d?'Sim':'';}
  // O risco e as duplicatas usam o nome original; só a exibição e os filtros usam o nome do VERA.
  const vera=t=>{const E=globalThis.CampoEspecies,novo=E&&t.especies?species(t).map(E.nome).join(', '):t.especies;return novo===t.especies?t:{...t,especies:novo,especieOriginal:t.especies};};
  return [...atual,...novas].map(vera);}
 // Prévia de Street View é cadastro de árvore, mas o poste só conta como mapeado depois da conferência em campo.
 const previa=t=>t.levantamento==='Street View (prévia)';
 function semPrevias(byPost,trees,postId){const out=new Map(byPost);for(const t of trees||[]){if(!previa(t))continue;const post=postId(t.poste);if(!out.has(post))continue;const n=out.get(post)-1;if(n>0)out.set(post,n);else out.delete(post);}return out;}
 return {previa,semPrevias,liveTree,merge,baseTree,matches,filters,species};
})();
