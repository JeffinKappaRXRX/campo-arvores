'use strict';
// Nomes de espécie aceitos pelo VERA (Configurações > Vegetação > Espécies), lidos na tela em 29/12/2026.
// O VERA só aceita o nome popular exato. Espécie nova no VERA: incluir em CATALOGO. Grafia nova do campo: incluir em GRAFIAS.
(root=>{
 const CATALOGO=["ABACATEIRO","ACACIA","ACAI","ALECRIM","ALFENEIRO","AMEIXEIRA","AMENDOIM BRAVO","AMENDOIM DO CAMPO","AMESCLA","AMOREIRA","ANGELIM","ANGICO-VERMELHO","APUI","ARATICUM","ARAUCARIA","ARECA","AROEIRA","AROEIRA SALSA","AROEIRA-BRANCA","ARVORE MASTRO","BABACA","BABAÇU","BACURI","BACURIZEIRO","BAGINHA","BAMBU","BAMBU 101 A 300 M²","BAMBU 301 A 500 M²","BAMBU 31 A 100 M²","BAMBU 501 A 1000 M²","BAMBU ACIMA DE 1000 M²","BAMBU ATÉ 30 M²","BANANEIRA","BIRIBA","BONIFACIO","BOUGANVILEA","BRASILEIRINHA","BURITI","CACAU","CAJAZEIRA","CAJUEIRO","CALISTEMON","CANAFISTULA","CANELINHA","CARAMBOLEIRA","CASSIA","CASTANHEIRA","CEDRO","CEGA MACHADO","CERCA VIVA","CERCA VIVA 31 A 100 M LINEAR","CERCA VIVA ACIMA DE 100 M LINEAR","CERCA VIVA ATÉ 30 M LINEAR","CHA-DE-BUGRE","CHEFLERA","CHICHÁ","CINAMOMO","CIPRESTE","COLEOTÉRIA","COPAÍBA","COQUEIRO","CORACAO DE NEGRO","CUPUACU","DENDEZEIRO","EMBAUBA","EMBIRIÇU","ERITHRINA","ESCUMILHA AFRICANA","ESPATODEA","ESPIRRADEIRA","EUCALIPTO","EUCALIPTO 11 A 20 UNIDADES","EUCALIPTO 2 A 10 UNIDADES","EUCALIPTO 21 A 30 UNIDADES","EUCALIPTO 30 A 50 UNIDADES","EUCALIPTO 50 A 100 UNIDADES","EUCALIPTO ACIMA DE 100 UNIDADES","FARINHA SECA","FAVEIRO","FICUS","FICUS LIRATA","FLAMBOYANT","FLAMBOYANT AMARELO","FRUTA DO CONDE","FRUTA PAO","FRUTA SABAO","GOIABEIRA","GRAVIOLA","GUAJUVIRA","GUANANDI","HIBISCO","INAJA","INGA","INGA FERRADURA","IPÊ","IPE MIRIM","JACARANDA","JACARANDA-MIMOSO","JACARÉ","JAMBO","JAMBOLAO","JAQUEIRA","JATOBÁ","JENIPAPO","JERIVA","LEITEIRA","LEUCENA","LICURI","LIMAO CHINA","LIMAO TAITI","LIMOEIRO","LIMPEZA DE FAIXA","LIMPEZA DE FAIXA 101 A 500 M²","LIMPEZA DE FAIXA 501 A 2000 M²","LIMPEZA DE FAIXA ACIMA DE 2000 M²","LIMPEZA DE FAIXA ATÉ 100 M²","LOFANTERA","MACAUBA","MAE DO CACAU","MAGNOLIA","MAMOEIRO","MANACA-DA-SERRA","MANGUEIRA","MARMELEIRO-DO-CAMPO","MIRINDIBA","MOGNO","MULATEIRO","MUNGUBA","MURTA","NAO ESPECIFICADO","NIM INDIANO","OITI","ORELHA DE MACACO","PAINEIRA","PALMEIRA","PALMEIRA IMPERIAL","PALMEIRA REAL","PALMEIRA-CARIOTA","PATA DE VACA","PAU-AMENDOIM","PAU DOCE","PAU FERRO","PAU-DE-FACHO","PINUS","PITANGUEIRA","PUPUNHA","QUARESMEIRA","RESEDA","ROMAZEIRA","SABONETEIRA","SALIX","SAMAUMA","SANSÃO DO CAMPO","SANSÃO DO CAMPO (CERCA-VIVA)","SAPUCAIA","SARANDI","SERIGUELA","SERINGUEIRA","SETE CASCAS","SETE COPAS","SIBIPIRUNA","SOMBREIRO","TAMARINDEIRO","TANGERINA","TECA","TIPUANA","TRIPLARIS","TUIA","URUCUM"];
 const GRAFIAS={"ABACATE":"ABACATEIRO","ACAI DE PLANTA":"ACAI","ACAIZEIRO":"ACAI","ACEITONA":"JAMBOLAO","AGUANO MOGNO BRASILEIRO SWIETENIA":"MOGNO","AMENDOEIRA":"CASTANHEIRA","AMORA":"AMOREIRA","ANGICO":"ANGICO-VERMELHO","APOIAR DE PLANTA":"APUI","APOIO DE PLANTA":"APUI","APOIR":"APUI","APOIR DE PLANTA":"APUI","APOIR DE PLANTA OK":"APUI","APUIR":"APUI","APUIR DE PLANTA":"APUI","APUIR DEPLATA":"APUI","APUIZEIRO":"APUI","ARVORE MASTRO POLYALHIA":"ARVORE MASTRO","AZEITONA":"JAMBOLAO","AZEITONA PRETA":"JAMBOLAO","AZEITONEIRA":"JAMBOLAO","BANANA":"BANANEIRA","BANBU":"BAMBU","BIRIBAR":"BIRIBA","BISNAGUEIRA":"ESPATODEA","BURITIR":"BURITI","BURITIZEIRO":"BURITI","BURRITI":"BURITI","CACAUEIRO":"CACAU","CAJA":"CAJAZEIRA","CAJASEIRA":"CAJAZEIRA","CAJU":"CAJUEIRO","CARAMBOLA":"CARAMBOLEIRA","CASSIA GRANDE":"CASSIA","CASSIANO JAVANESA":"CASSIA","CIRIGUELA":"SERIGUELA","COCO":"COQUEIRO","CUPUACUZEIRO":"CUPUACU","DENDE":"DENDEZEIRO","ELCALIPTO":"EUCALIPTO","EMGAR":"INGA","EMGASEIRA":"INGA","ERITRINA":"ERITHRINA","FICUS BENJAMIM":"FICUS","FICUS BENJAMINA":"FICUS","FICUS FIGUEIRA FICUS BENJAMINA":"FICUS","FIGUEIRA":"FICUS","FLAMBOIA":"FLAMBOYANT","FLAMBOIANT":"FLAMBOYANT","GOIABA":"GOIABEIRA","GOITI":"OITI","GRAVIOLEIRA":"GRAVIOLA","INGA CIPO":"INGA","INGA DO CAMPO":"INGA","INGA DO MATO":"INGA","INGAZEIRA":"INGA","INGAZEIRO":"INGA","IPE AMARELO":"IPÊ","IPE BRANCO":"IPÊ","IPE DE JARDIM":"IPE MIRIM","IPE ROSA":"IPÊ","IPE ROXO":"IPÊ","IPE VERDE":"IPÊ","JACA":"JAQUEIRA","JAMBEIRO":"JAMBO","JAMELAO":"JAMBOLAO","JANBO":"JAMBO","JENIPAPEIRO":"JENIPAPO","JUCA":"PAU FERRO","LANTERNEIRA":"LOFANTERA","LIMAO":"LIMOEIRO","LIMAO GALEGO":"LIMOEIRO","MAMAO":"MAMOEIRO","MANGA":"MANGUEIRA","MUNGUBA PACHIRA":"MUNGUBA","NEEM":"NIM INDIANO","NIM":"NIM INDIANO","PALHEIRA":"PALMEIRA","PALMEIRAS":"PALMEIRA","PAU MULATO":"MULATEIRO","PELTOPHORUM":"FLAMBOYANT AMARELO","PINHA":"FRUTA DO CONDE","PITANGA":"PITANGUEIRA","ROMA":"ROMAZEIRA","SIRIGUELA":"SERIGUELA","SONBRERO":"SOMBREIRO","SUMAUMA":"SAMAUMA","TAMARINDO":"TAMARINDEIRO","TAMARINO":"TAMARINDEIRO","TAPEREBA":"CAJAZEIRA","TECA DE PLANTA":"TECA","TECTONA":"TECA","URUCU":"URUCUM"};
 const CIENTIFICOS={"FICUS INSIPIDA":"APUI","ANADENANTHERA COLUBRINA":"ANGICO-VERMELHO","PERSEA AMERICANA":"ABACATEIRO","EUTERPE PRECATORIA":"ACAI","EUTERPE OLERACEA":"ACAI","MORUS NIGRA":"AMOREIRA","MORUS INDICA":"AMOREIRA","MORUS ALBA":"AMOREIRA","MONOON LONGIFOLIUM":"ARVORE MASTRO","POLYALTHIA LONGIFOLIA":"ARVORE MASTRO","ATTALEA PHALERATA":"BACURI","ATTALEA SPECIOSA":"BABAÇU","ATTALEA MARIPA":"INAJA","PLATONIA INSIGNIS":"BACURIZEIRO","STRYPHNODENDRON PULCHERRIMUM":"BAGINHA","ANNONA MUCOSA":"BIRIBA","ANNONA MURICATA":"GRAVIOLA","ANNONA CRASSIFLORA":"ARATICUM","ANNONA SQUAMOSA":"FRUTA DO CONDE","MAURITIA FLEXUOSA":"BURITI","THEOBROMA CACAO":"CACAU","THEOBROMA GRANDIFLORUM":"CUPUACU","SPONDIAS MOMBIN":"CAJAZEIRA","SPONDIAS PURPUREA":"SERIGUELA","ANACARDIUM OCCIDENTALE":"CAJUEIRO","AVERRHOA CARAMBOLA":"CARAMBOLEIRA","TERMINALIA CATAPPA":"CASTANHEIRA","BERTHOLLETIA EXCELSA":"CASTANHEIRA","PHYSOCALYMMA SCABERRIMUM":"CEGA MACHADO","ALBIZIA LEBBECK":"CORACAO DE NEGRO","COCOS NUCIFERA":"COQUEIRO","ELAEIS GUINEENSIS":"DENDEZEIRO","SPATHODEA CAMPANULATA":"ESPATODEA","DELONIX REGIA":"FLAMBOYANT","PELTOPHORUM PTEROCARPUM":"FLAMBOYANT AMARELO","PELTOPHORUM DUBIUM":"CANAFISTULA","ARTOCARPUS ALTILIS":"FRUTA PAO","ARTOCARPUS HETEROPHYLLUS":"JAQUEIRA","PSIDIUM GUAJAVA":"GOIABEIRA","TECOMA STANS":"IPE MIRIM","JACARANDA MIMOSIFOLIA":"JACARANDA-MIMOSO","SYZYGIUM MALACCENSE":"JAMBO","SYZYGIUM CUMINI":"JAMBOLAO","SYZYGIUM JAMBOLANUM":"JAMBOLAO","HYMENAEA COURBARIL":"JATOBÁ","GENIPA AMERICANA":"JENIPAPO","SYAGRUS ROMANZOFFIANA":"JERIVA","LEUCAENA LEUCOCEPHALA":"LEUCENA","CITRUS LIMON":"LIMOEIRO","CITRUS AURANTIUM":"TANGERINA","CITRUS RETICULATA":"TANGERINA","LOPHANTHERA LACTESCENS":"LOFANTERA","ACROCOMIA ACULEATA":"MACAUBA","GLIRICIDIA SEPIUM":"MAE DO CACAU","CARICA PAPAYA":"MAMOEIRO","MANGIFERA INDICA":"MANGUEIRA","SWIETENIA MACROPHYLLA":"MOGNO","SWIETENIA MAHAGONI":"MOGNO","CALYCOPHYLLUM SPRUCEANUM":"MULATEIRO","PACHIRA AQUATICA":"MUNGUBA","AZADIRACHTA INDICA":"NIM INDIANO","MOQUILEA TOMENTOSA":"OITI","LICANIA TOMENTOSA":"OITI","CEIBA PENTANDRA":"SAMAUMA","CEIBA SPECIOSA":"PAINEIRA","ROYSTONEA OLERACEA":"PALMEIRA IMPERIAL","ROYSTONEA REGIA":"PALMEIRA REAL","CARYOTA MITIS":"PALMEIRA-CARIOTA","LIBIDIBIA FERREA":"PAU FERRO","CAESALPINIA FERREA":"PAU FERRO","EUGENIA UNIFLORA":"PITANGUEIRA","BACTRIS GASIPAES":"PUPUNHA","LAGERSTROEMIA INDICA":"RESEDA","LAGERSTROEMIA SPECIOSA":"ESCUMILHA AFRICANA","PUNICA GRANATUM":"ROMAZEIRA","SAPINDUS SAPONARIA":"SABONETEIRA","MIMOSA CAESALPINIIFOLIA":"SANSÃO DO CAMPO","HEVEA BRASILIENSIS":"SERINGUEIRA","CENOSTIGMA PLUVIOSUM":"SIBIPIRUNA","CAESALPINIA PLUVIOSA":"SIBIPIRUNA","CLITORIA FAIRCHILDIANA":"SOMBREIRO","TAMARINDUS INDICA":"TAMARINDEIRO","TECTONA GRANDIS":"TECA","TIPUANA TIPU":"TIPUANA","TRIPLARIS AMERICANA":"TRIPLARIS","BIXA ORELLANA":"URUCUM","CEDRELA FISSILIS":"CEDRO","CEDRELA ODORATA":"CEDRO","MELIA AZEDARACH":"CINAMOMO","NERIUM OLEANDER":"ESPIRRADEIRA","FICUS LYRATA":"FICUS LIRATA"};
 // Gêneros que o VERA cadastra como "sp.".
 const GENEROS={"FICUS":"FICUS","INGA":"INGA","CASSIA":"CASSIA","SENNA":"CASSIA","HANDROANTHUS":"IPÊ","TABEBUIA":"IPÊ","ROSEODENDRON":"IPÊ","CECROPIA":"EMBAUBA","EUCALYPTUS":"EUCALIPTO","MUSA":"BANANEIRA","PINUS":"PINUS","BAUHINIA":"PATA DE VACA","JACARANDA":"JACARANDA","COPAIFERA":"COPAÍBA","BAMBUSA":"BAMBU"};
 // Nomes que dependem de confirmação em campo: nunca são trocados sozinhos.
 const CONFIRMAR={"CASTANHOLA":"CASTANHEIRA","BORDAO":"BORDAO DE VELHO","CAJARANA":"CAJAZEIRA","CAMPECHE":"CAMPECHE","ALBIZIA":"CORACAO DE NEGRO","ESPIHERO":"ESPINHEIRO","ESPINHERO":"ESPINHEIRO","ISPINHERO":"ESPINHEIRO","FREIGORGE":"FREIJO","FREIXO DE CABO":"FREIJO","JOABOTAN":"JAMBOLAO","ACETONA OU JA BOTAO":"JAMBOLAO","CHUVA DE OURO":"LOFANTERA","MULUNGOM":"MULUNGU","SAPOTA BRANCA":"SAPOTA BRANCA","FAVEIRA":"SOMBREIRO","ARVORE ORELHA DE ELEFANTE":"TAMBORIL","ENTOROLOBIO":"TAMBORIL"};
 const FORA_DA_LISTA=/^(NAO ESPECIFICADO|LIMPEZA DE FAIXA|CERCA VIVA .|BAMBU .|EUCALIPTO .)/;
 const chave=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
 const catalogo=new Map(CATALOGO.map(n=>[chave(n),n]));
 const VAZIO=/^(|ARVORE|NAO IDENTIFICAD[AO]|NAO SEI NOME|DESCONHECID[AO]|SEM IDENTIFICACAO|TREPADEIRAS?)$/;
 function popular(texto){
  const k=chave(texto);
  for(const c of [k,k.replace(/^\d+ /,''),k.replace(/^\d+ /,'').replace(/S$/,'')]){
   if(CONFIRMAR[c])return null;
   const nome=catalogo.get(c)||GRAFIAS[c];if(nome)return nome;
  }
  return null;
 }
 function cientifico(texto){
  const m=/^\s*([A-ZÀ-Ý][a-zà-ÿ]+)\s+(?:[×x]\s*)?([a-zà-ÿ-]+)/.exec(texto);if(!m)return null;
  const genero=chave(m[1]),especie=chave(m[2]);
  return CIENTIFICOS[genero+' '+especie]||GENEROS[genero]||null;
 }
 // situacao: ok | vazio | varias | sem_nome
 function resolver(valor){
  const original=String(valor??'').trim(),k=chave(original);
  if(VAZIO.test(k))return {nome:'',situacao:'vazio',original};
  if(CONFIRMAR[k])return {nome:'',situacao:'sem_nome',original,sugestao:CONFIRMAR[k]};
  const direto=popular(original);if(direto)return {nome:direto,situacao:'ok',original};
  const corte=original.indexOf(' · ');
  if(corte>0){
   // O científico manda: "Mulateiro · Pentaclethra" não é o mulateiro do VERA.
   const nome=cientifico(original.slice(corte+3));
   return nome?{nome,situacao:'ok',original}:{nome:'',situacao:'sem_nome',original};
  }
  const puro=cientifico(original);if(puro)return {nome:puro,situacao:'ok',original};
  const partes=original.split(/\s*[,;\/+]\s*|\s+e\s+/i).filter(Boolean);
  if(partes.length>1){
   const nomes=new Set(partes.map(p=>popular(p)||'?'+chave(p)));
   if(nomes.size===1&&![...nomes][0].startsWith('?'))return {nome:[...nomes][0],situacao:'ok',original};
   return {nome:'',situacao:'varias',original};
  }
  return {nome:'',situacao:'sem_nome',original};
 }
 // Nome do VERA quando existe; senão, o texto como foi escrito.
 const nome=valor=>resolver(valor).nome||String(valor??'');
 function exibir(objeto){
  if(!objeto||typeof objeto.species!=='string'||!objeto.species)return objeto;
  const novo=nome(objeto.species);
  return novo===objeto.species?objeto:{...objeto,species:novo,speciesOriginal:objeto.species};
 }
 // Troca a coluna ESPECIE do template e devolve a conferência para a aba "Espécies".
 function padronizarLinhas(headers,rows){
  const coluna=headers.indexOf('ESPECIE'),contagem=new Map();
  if(coluna<0)return {rows,conferencia:[],semNome:0,trocadas:0};
  let semNome=0,trocadas=0;
  const saida=rows.map(row=>{
   const r=resolver(row[coluna]),final=r.nome||r.original,item=contagem.get(r.original)||{...r,final,total:0};
   item.total++;contagem.set(r.original,item);
   if(r.situacao!=='ok')semNome++;else if(final!==r.original)trocadas++;
   const nova=row.slice();nova[coluna]=final;return nova;
  });
  const ordem={sem_nome:0,varias:1,vazio:2,ok:3},texto={ok:'Nome do VERA',vazio:'Sem espécie: identificar',varias:'Mais de uma espécie na ficha: separar',sem_nome:'Sem nome igual no VERA: confirmar ou cadastrar'};
  const conferencia=[...contagem.values()].sort((a,b)=>ordem[a.situacao]-ordem[b.situacao]||b.total-a.total)
   .map(i=>[i.original||'(vazio)',i.nome,i.total,texto[i.situacao]+(i.sugestao?' (parece '+i.sugestao+')':'')]);
  return {rows:saida,conferencia,semNome,trocadas};
 }
 function lerCsv(text){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];
   if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
   else if(c==='"')quoted=true;else if(c===';'){row.push(cell);cell='';}
   else if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}else cell+=c;}
  if(cell||row.length){row.push(cell);rows.push(row);}
  return rows;
 }
 function padronizarCsv(text){
  const [headers,...rows]=lerCsv(text.replace(/^\uFEFF/,'')),r=padronizarLinhas(headers,rows);
  const celula=v=>/[;"\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v;
  return {...r,csv:'\uFEFF'+[headers,...r.rows].map(l=>l.map(celula).join(';')).join('\r\n')+'\r\n'};
 }
 // Lista de sugestões e troca do nome ao sair do campo. Nunca impede de salvar.
 function ligarCampo(input,aviso){
  if(!input||input.dataset.especieVera)return;input.dataset.especieVera='1';
  const doc=input.ownerDocument;
  if(!doc.getElementById('especiesVeraLista')){
   const lista=doc.createElement('datalist');lista.id='especiesVeraLista';
   for(const n of CATALOGO)if(!FORA_DA_LISTA.test(chave(n))){const o=doc.createElement('option');o.value=n;lista.append(o);}
   doc.body.append(lista);
  }
  input.setAttribute('list','especiesVeraLista');input.autocomplete='off';
  input.addEventListener('change',()=>{
   const r=resolver(input.value);
   if(r.situacao==='ok'&&r.nome!==input.value)input.value=r.nome;
   if(aviso)aviso(r);
  });
 }
 root.CampoEspecies={CATALOGO,resolver,nome,exibir,padronizarLinhas,padronizarCsv,ligarCampo};
 if(typeof module!=='undefined')module.exports=root.CampoEspecies;
})(typeof globalThis!=='undefined'?globalThis:self);
