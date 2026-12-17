'use strict';
// Plano de Poda MT: lê os arquivos do SGM (OS abertas, OS executadas, MO aberta e MO executada) e a base de chaves,
// e monta a base compacta que a Central mostra. Roda no navegador (botão de atualização) e no Node (testes).
// Regras (iguais ao BI "Controle de Manutenção - Planos - V1", com as correções combinadas com o Jefferson):
// - Situação da OS: EXECUTADA é executada; qualquer outro status é pendente.
// - Quantidade de poda da OS: MO procurada pela OS primária; se não achar, pela secundária; sem MO, a OS de poda vale 1 árvore.
//   MO aberta: maior quantidade por recurso, LV e LM somados, cada um limitado a 10 (regra do BI).
//   MO executada: mesma escala do BI (a partir de 01/03/2024 divide quantidades grandes, limite 10 nas antigas).
// - Tipo da OS pelo código do esquema; prioridade EMERGENCIAL vira emergencial (como no BI).
// - Inspeção: OS de inspeção da área MT; vale a data de término mais recente da chave.
(function(root){
 const RX_UTM={a:6378137,k0:1-1/2500,f:0.00335281068};
 function utmParaLatLon(x,y){
  x=Number(String(x??'').replace(',','.'));y=Number(String(y??'').replace(',','.'));
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<100000||x>900000||y<8000000||y>10000000)return null;
  const a=RX_UTM.a,k0=RX_UTM.k0,f=RX_UTM.f,e2=2*f-f*f,ep2=e2/(1-e2),e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2)),lon0=-69*Math.PI/180;
  const M=(y-10000000)/k0,mu=M/(a*(1-e2/4-3*e2*e2/64-5*e2*e2*e2/256));
  const lat1=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1*e1/16-55*e1**4/32)*Math.sin(4*mu)+(151*e1**3/96)*Math.sin(6*mu);
  const c1=ep2*Math.cos(lat1)**2,t1=Math.tan(lat1)**2,n1=a/Math.sqrt(1-e2*Math.sin(lat1)**2),r1=a*(1-e2)/Math.pow(1-e2*Math.sin(lat1)**2,1.5),d=(x-500000)/(n1*k0);
  const lat=lat1-(n1*Math.tan(lat1)/r1)*(d*d/2-(5+3*t1+10*c1-4*c1*c1-9*ep2)*d**4/24+(61+90*t1+298*c1+45*t1*t1-252*ep2-3*c1*c1)*d**6/720);
  const lon=lon0+(d-(1+2*t1+c1)*d**3/6+(5-2*c1+28*t1-3*c1*c1+8*ep2+24*t1*t1)*d**5/120)/Math.cos(lat1);
  const la=lat*180/Math.PI,lo=lon*180/Math.PI;
  return la>-12&&la<-6&&lo>-75&&lo<-65?[Math.round(la*1e6)/1e6,Math.round(lo*1e6)/1e6]:null;
 }
 // Leitor de texto delimitado com aspas (campos podem ter quebra de linha dentro das aspas).
 function* linhas(texto,sep){
  const n=texto.length;let i=0;if(texto.charCodeAt(0)===0xFEFF)i=1;
  while(i<n){
   const row=[];let campo='',aspas=false,inicio=true;
   for(;i<n;i++){
    const ch=texto[i];
    if(aspas){if(ch==='"'){if(texto[i+1]==='"'){campo+='"';i++;}else aspas=false;}else campo+=ch;continue;}
    if(ch==='"'&&inicio){aspas=true;inicio=false;continue;}
    if(ch===sep){row.push(campo);campo='';inicio=true;continue;}
    if(ch==='\r')continue;
    if(ch==='\n'){i++;break;}
    campo+=ch;inicio=false;
   }
   row.push(campo);
   if(row.length>1||row[0]!=='')yield row;
  }
 }
 const sem=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
 const osNum=v=>String(v??'').replace(/\s+/g,' ').trim().toUpperCase();
 // "dd/mm/aaaa hh:mm:ss" ou "aaaa-mm-dd" → "aaaa-mm-dd".
 function dia(v){const s=String(v??'').trim();let m=/^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);if(m)return m[3]+'-'+m[2]+'-'+m[1];m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s);return m?m[0]:'';}
 const numero=v=>{const s=String(v??'').trim();if(!s)return null;const t=s.includes(',')?s.replace(/\./g,'').replace(',','.'):s,n=Number(t);return Number.isFinite(n)?n:null;};
 function tabelaCabecalho(texto,sep,nome){const it=linhas(texto,sep),cab=it.next().value;if(!cab)throw new Error(nome+': arquivo vazio.');return {cab:cab.map(c=>c.trim()),it};}
 function indice(cab,nome,arquivo,obrigatorio=true){const i=cab.indexOf(nome);if(i<0&&obrigatorio)throw new Error(arquivo+': coluna '+nome+' não encontrada. Confira se é o arquivo certo.');return i;}

 // MO aberta: Número OS → {lv,lm} (maior quantidade por recurso, somada; cada lado limitado a 10).
 function lerMOAberta(texto){
  const {cab,it}=tabelaCabecalho(texto,';','MO ABERTA'),iOS=indice(cab,'Número OS','MO ABERTA'),iRec=18,iQtd=19,iDesc=20;
  if(!/Quantidade/i.test(cab[iQtd]||''))throw new Error('MO ABERTA: a coluna Quantidade não está na posição esperada.');
  const porRecurso=new Map();
  for(const r of it){const os=osNum(r[iOS]);if(!os)continue;const lado=/LV|VIVA/.test(sem(r[iDesc]))?'lv':'lm',q=numero(r[iQtd]);if(q==null)continue;const k=os+'|'+(r[iRec]||'')+'|'+lado;const a=porRecurso.get(k);if(a==null||q>a)porRecurso.set(k,q);}
  const out=new Map();
  for(const [k,q] of porRecurso){const [os,,lado]=k.split('|');const o=out.get(os)||{lv:0,lm:0};o[lado]+=q;out.set(os,o);}
  for(const o of out.values()){o.lv=Math.min(o.lv,10);o.lm=Math.min(o.lm,10);}
  return out;
 }
 // MO executada: escala do BI por data de término; maior valor por (OS, recurso, lado), somado por OS.
 function escalaExec(q,termino){
  if(termino>='2024-03-01')return q>=300?q/30:q>=100?q/25:q>=20?q/10:q>=10?10:q;
  if(termino>='2024-02-13')return q>=20?q/10:q>=10?10:q;
  return q>=10?10:q;
 }
 function lerMOExecutada(textos){
  const porRecurso=new Map();
  for(const texto of textos){
   if(!texto)continue;
   const {cab,it}=tabelaCabecalho(texto,';','MO EXECUTADA'),iOS=indice(cab,'Número OS','MO EXECUTADA'),iTerm=indice(cab,'DataTérmino','MO EXECUTADA');
   // Agrupa pela coluna CodRecurso (a 1ª; na MO executada costuma vir vazia), como o BI: códigos repetidos da mesma poda não somam duas vezes.
   const iRec=18,iQtd=23,iNat=25;
   if(!/ExecQtde/i.test(cab[iQtd]||''))throw new Error('MO EXECUTADA: a coluna ExecQtde não está na posição esperada.');
   for(const r of it){const os=osNum(r[iOS]),nat=r[iNat];if(!os||!nat)continue;const termino=dia(r[iTerm]);if(!termino)continue;const q0=numero(r[iQtd]);if(q0==null)continue;const q=Math.round(escalaExec(q0,termino));if(!q)continue;const lado=/LV|VIVA/.test(sem(nat))?'lv':'lm',k=os+'|'+(r[iRec]||'')+'|'+lado;const a=porRecurso.get(k);if(a==null||q>a)porRecurso.set(k,q);}
  }
  const out=new Map();
  for(const [k,q] of porRecurso){const [os,,lado]=k.split('|');const o=out.get(os)||{lv:0,lm:0};o[lado]+=q;out.set(os,o);}
  return out;
 }
 // Classificação do esquema: tipo (PODA, INSPEÇÃO, MANUTENÇÃO) e dados (área, serviço, ação, tensão).
 function classifica(base,cod,desc,prioridade){
  const tipoEsq=base.esquemas?.[cod]||'',dados=base.dadosEsquema?.[desc]||[],area=dados[0]||'',acao=dados[2]||'',tensao=dados[3]||'';
  const tipo=tipoEsq==='INSPEÇÃO'?'INSPEÇÃO':sem(prioridade)==='EMERGENCIAL'?'EMERGENCIAL':tipoEsq;
  return {tipo,area,acao,tensao};
 }
 // Monta a base: chaves + OS de poda MT + OS de inspeção MT das chaves do plano.
 function montar({base,sgmOS,sgmExec,moAberta,moExec=[],nomes={},hoje}){
  if(!base||!Array.isArray(base.chaves)||!base.chaves.length)throw new Error('Base de chaves ausente.');
  if(!base.esquemas||!base.dadosEsquema)throw new Error('A base de chaves não trouxe a classificação dos esquemas.');
  base={...base,fonte:base.fonte||base.chavesFonte,geradoEm:base.geradoEm&&base.tipo!=='arbora-plano-poda-mt'?base.geradoEm:base.chavesGeradoEm||base.geradoEm};
  const chaves=new Set(base.chaves.map(k=>sem(k.c)));
  const moA=lerMOAberta(moAberta||''),moE=lerMOExecutada(Array.isArray(moExec)?moExec:[moExec]);
  const os=[],vistos=new Set(),cont={lidas:0,poda:0,insp:0,foraDoPlano:0};
  const processa=(texto,executado)=>{
   const nome=executado?'SGM OS EXEC':'SGM OS',{cab,it}=tabelaCabecalho(texto,'\t',nome);
   const I=n=>indice(cab,n,nome),Io=n=>indice(cab,n,nome,false);
   const iPrim=I('NUM_OS_PRIMARIA'),iIntP=I('OS_INT_PRIMARIA'),iSec=Io('NUM_OS_SECUNDARIA'),iIntS=Io('OS_INT_SECUNDARIA'),iChave=I('NUM_OPERATIVO'),iStatus=I('STATUS_OS'),iCod=I('COD_ESQUEMA'),iDesc=I('DESC_ESQUEMA'),iPri=I('PRIORIDADE'),iCri=I('DATA_CRIACAO'),iTerm=Io('DATA_TERMINO'),iX=I('COORD_X'),iY=I('COORD_Y'),iEq=Io('EQUIPE_PROGRAMADA'),iEqE=Io('EQUIPE_EXEC'),iIni=Io('INICIO_PROGRAMADA'),iId=Io('ID_GIS'),iAlim=Io('ALIMENTADOR'),iObs=Io('OBSERVACAO');
   for(const r of it){
    cont.lidas++;
    const chave=sem(r[iChave]);if(!chave)continue;
    const cl=classifica(base,String(r[iCod]||'').trim(),String(r[iDesc]||'').trim(),r[iPri]);
    const ehInsp=cl.tipo==='INSPEÇÃO'&&cl.area==='MT';
    const ehPoda=(cl.tipo==='PODA'||cl.tipo==='EMERGENCIAL'||cl.tipo==='MANUTENÇÃO')&&cl.acao==='PODA'&&cl.tensao!=='BT'&&cl.area==='MT';
    if(!ehInsp&&!ehPoda)continue;
    if(!chaves.has(chave)){cont.foraDoPlano++;continue;}
    // OS inativada no SGM (número INATIVO…) e alimentador SOG (demanda do MLA) ficam fora, como no SIGORA.
    if(/^INATIV/.test(osNum(r[iPrim]))||(iSec>=0&&/^INATIV/.test(osNum(r[iSec])))||(iAlim>=0&&/^SOG/.test(sem(r[iAlim]))))continue;
    const prim=osNum(r[iPrim]),sec=iSec>=0?osNum(r[iSec]):'',chaveDup=(r[iIntP]||prim)+'|'+(iIntS>=0?r[iIntS]||'':'');
    if(executado){if(vistos.has('E|'+prim))continue;vistos.add('E|'+prim);}
    if(vistos.has(chaveDup))continue;vistos.add(chaveDup);
    const status=String(r[iStatus]||'').trim().toUpperCase(),exec=status==='EXECUTADA';
    const criacao=dia(r[iCri]),termino=iTerm>=0?dia(r[iTerm]):'';
    if(ehInsp){cont.insp++;os.push({k:'I',os:prim,sec,c:chave,st:exec?'E':'P',stt:status,cr:criacao,te:exec?termino:'',esq:String(r[iDesc]||'').trim(),pri:String(r[iPri]||'').trim(),eq:String((iEqE>=0&&r[iEqE])||(iEq>=0&&r[iEq])||'').trim(),pg:iIni>=0?dia(r[iIni]):''});continue;}
    if(!exec&&cl.tipo==='MANUTENÇÃO')continue;
    const mo=exec?(moE.get(prim)||moE.get(sec)):(moA.get(prim)||moA.get(sec));
    let lv=mo?mo.lv:0,lm=mo?mo.lm:0;const origemMO=mo?(exec?(moE.has(prim)?'P':'S'):(moA.has(prim)?'P':'S')):'';
    const desc=String(r[iDesc]||'').trim(),mc=/^MC\s*-/i.test(desc),podaReal=cl.tipo!=='MANUTENÇÃO'||mc;
    let qtd=lv+lm;
    if(!qtd){if(cl.tipo==='MANUTENÇÃO'&&!mc)continue;qtd=1;}
    cont.poda++;
    const ll=utmParaLatLon(r[iX],r[iY]);
    os.push({k:'P',os:prim,sec,c:chave,st:exec?'E':'P',stt:status,cr:criacao,te:exec?termino:'',esq:desc,mc:mc?1:0,q:qtd,lv,lm,mo:origemMO||'-',pri:String(r[iPri]||'').trim(),eq:String((iEqE>=0&&r[iEqE])||(iEq>=0&&r[iEq])||'').trim(),pg:iIni>=0?dia(r[iIni]):'',id:iId>=0?String(r[iId]||'').replace(/^226-/,''):'',alim:iAlim>=0?String(r[iAlim]||'').trim():'',lat:ll?ll[0]:null,lon:ll?ll[1]:null,real:podaReal?1:0});
   }
  };
  if(sgmOS)processa(sgmOS,false);
  if(sgmExec)processa(sgmExec,true);
  // Executadas antigas não entram em nenhum ciclo: guarda de 2025 em diante.
  const corte='2025-01-01',enxuto=os.filter(o=>o.st==='P'||(o.te||'')>=corte);
  return {tipo:'arbora-plano-poda-mt',versao:1,geradoEm:new Date().toISOString(),hoje:hoje||new Date().toISOString().slice(0,10),fontes:nomes,contagem:cont,
   chaves:base.chaves,chavesFonte:base.fonte||'',chavesGeradoEm:base.geradoEm||'',esquemas:base.esquemas,dadosEsquema:base.dadosEsquema,os:enxuto};
 }

 // ---------- Cálculo da tela ----------
 const CICLOS_PADRAO=[
  {nome:'Ciclo 1 2026',inicio:'2025-11-01',fim:'2026-09-30',marco:'2025-11-01'},
  {nome:'Ciclo 2 2026',inicio:'2026-10-01',fim:'2027-09-30',marco:'2026-10-01'}
 ];
 const addMeses=(d,m)=>{const [a,b,c]=d.split('-').map(Number),x=new Date(Date.UTC(a,b-1+m,c));return x.toISOString().slice(0,10);};
 const addDias=(d,n)=>{const [a,b,c]=d.split('-').map(Number);return new Date(Date.UTC(a,b-1,c+n)).toISOString().slice(0,10);};
 // Prazo da poda (regra do BI sem dado de crescimento do VERA): 6 meses após a criação da OS pendente.
 function prazo(o,hoje){if(o.k!=='P'||o.st!=='P'||!o.cr)return '';const p=addMeses(o.cr,6);return p<hoje?'Fora do Prazo':p<=addDias(hoje,30)?'Urgente (< 30 dias)':'Dentro do Prazo';}
 // Ordem de ataque da poda pendente: prazo, trecho, prioridade da OS, clientes da chave, idade.
 const PESO_PRAZO={'Fora do Prazo':0,'Urgente (< 30 dias)':1,'Dentro do Prazo':2,'':3},PESO_PRI={URGENTE:0,EMERGENCIAL:0,ALTA:1,MEDIA:2,'MÉDIA':2,BAIXA:3};
 function ordemPoda(a,b){return (PESO_PRAZO[a.prazo]??3)-(PESO_PRAZO[b.prazo]??3)||String(a.t||'9').localeCompare(String(b.t||'9'))||(PESO_PRI[sem(a.pri)]??4)-(PESO_PRI[sem(b.pri)]??4)||(b.cli||0)-(a.cli||0)||String(a.cr).localeCompare(String(b.cr));}
 // Ordem de inspeção: T1 com poda pendente, depois as demais T1, depois T2 e só então T3; dentro de cada grupo, a nota da planilha de abertura. Sem nota: clientes e postes.
 const grupoInsp=k=>k.t==='1'?(k.podaPend>0?0:1):k.t==='2'?2:3;
 function ordemInspecao(a,b){return grupoInsp(a)-grupoInsp(b)||(a.rank??1e9)-(b.rank??1e9)||(b.cliJus||b.cli||0)-(a.cliJus||a.cli||0)||(b.postes||0)-(a.postes||0)||String(a.c).localeCompare(String(b.c));}
 function calcula(dados,{ciclo,incluirMC=false,hoje=dados.hoje,diasAlertaOS=30}={}){
  const cic=ciclo||CICLOS_PADRAO[CICLOS_PADRAO.length-1];
  const POLO={'RIO BRANCO':'RBR','BRASILEIA':'BRA','CRUZEIRO DO SUL':'CZS'},polo=v=>POLO[sem(v)]||v;
  // Conjunto: o mesmo nome com e sem acento vira um só; chave sem conjunto herda o do alimentador.
  const nomeConj=new Map(),conjAlim=new Map();
  for(const k of dados.chaves){if(!k.conj)continue;const n=sem(k.conj),a=nomeConj.get(n);if(!a||/[^\x00-\x7F]/.test(k.conj)&&!/[^\x00-\x7F]/.test(a))nomeConj.set(n,k.conj);if(k.alim&&!conjAlim.has(k.alim))conjAlim.set(k.alim,n);}
  const conj=k=>{const n=k.conj?sem(k.conj):conjAlim.get(k.alim);return n?nomeConj.get(n)||k.conj:'Sem conjunto';};
  const porChave=new Map(dados.chaves.map(k=>[sem(k.c),{...k,polo:polo(k.polo),conj:conj(k),insp:null,inspOS:'',inspAberta:null,podaPend:0,podaExec:0,osPend:0,osExec:0,podaBacklog:0,os:[]}]));
  const podas=[];
  for(const o of dados.os){
   const k=porChave.get(o.c);if(!k)continue;
   if(o.k==='I'){
    if(o.st==='E'){if(o.te&&o.te>=cic.marco&&(!k.insp||o.te>k.insp)){k.insp=o.te;k.inspOS=o.os;}}
    else if(!k.inspAberta||o.cr>k.inspAberta.cr)k.inspAberta=o;
    continue;
   }
   if(!incluirMC&&o.mc)continue;
   if(o.st==='P'){const p={...o,prazo:prazo(o,hoje),t:k.t,cli:k.cliJus||k.cli,backlog:o.cr&&o.cr<cic.inicio?1:0};podas.push(p);k.podaPend+=o.q;k.osPend++;if(p.backlog)k.podaBacklog+=o.q;k.os.push(p);}
   else if(o.te>=cic.inicio&&o.te<=cic.fim){podas.push({...o,prazo:'',t:k.t,cli:k.cliJus||k.cli});k.podaExec+=o.q;k.osExec++;k.os.push(o);}
  }
  const lista=[...porChave.values()];
  for(const k of lista){
   // Data manual (planilha de última inspeção) também vale se for depois do marco.
   if(k.im&&k.im>=cic.marco&&(!k.insp||k.im>k.insp)){k.insp=k.im;k.inspOS=k.inspOS||'manual';}
   const ab=k.inspAberta,dias=ab&&ab.cr?Math.round((Date.parse(hoje)-Date.parse(ab.cr))/864e5):null;
   k.sitInsp=k.insp?'Inspecionada':ab?'OS de inspeção aberta':'Criar OS';
   k.diasOSInsp=k.insp?null:dias;
   const al=[];
   if(!k.insp&&!ab)al.push('Sem OS de inspeção');
   if(!k.insp&&ab&&dias!=null&&dias>diasAlertaOS)al.push('OS de inspeção aberta há '+dias+' dias');
   if(!k.insp&&k.podaPend)al.push('Poda pendente sem inspeção no ciclo: programar junto');
   if(k.t!=='1'&&k.t!=='2'&&(k.reinc==='SIM'||k.frente==='CHAVE REINCIDENTE'))al.push('T3 reincidente');
   if(!k.id&&k.sitInsp==='Criar OS')al.push('Sem ID do SGM');
   k.alertas=al;
   const tot=k.podaPend+k.podaExec,totOS=k.osPend+k.osExec;
   k.avPoda=tot?k.podaExec/tot:(k.insp?1:null);
   k.avOS=totOS?k.osExec/totOS:(k.insp?1:null);
  }
  lista.sort(ordemInspecao).forEach((k,i)=>{k.ordem=i+1;});
  podas.filter(p=>p.st==='P').sort(ordemPoda).forEach((p,i)=>{p.ordem=i+1;});
  return {ciclo:cic,chaves:lista,podas,hoje};
 }
 const api={utmParaLatLon,linhas,lerMOAberta,lerMOExecutada,montar,calcula,prazo,ordemPoda,ordemInspecao,CICLOS_PADRAO,sem,dia};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.PlanoPodaMT=api;
})(typeof window!=='undefined'?window:globalThis);
