const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const docs=path.join(__dirname,'../docs'),E=require('../docs/especies-vera.js');
for(const [de,para] of Object.entries({'Goiti · Moquilea tomentosa Benth.':'OITI','Goiti':'OITI','Trepadeiras ':'TREPADEIRA','Sisal':'ARBUSTO','Envireira':'ENVIREIRA','Guapuruvu':'GUAPURUVU','Taxipreto':'TAXI PRETO','árvore-da-seda (Albizia julibrissin)':'ALBIZIA','Albízia · Falcataria falcata (L.) Greuter & R.Rankin':'ALBIZIA','Mandioca · Manihot esculenta Crantz':'ARBUSTO','Santol · Sandoricum koetjape (Burm.f.) Merr.':'SANTOL','Albizia lebbeck (L.) Benth.':'CORACAO DE NEGRO','AZEITONA-PRETA':'JAMBOLAO','IPÊ DE JARDIM':'IPE MIRIM','Azeitoneira':'JAMBOLAO','Apoir de planta':'APUI','FALSO-LOURO':'FREIJO','Freigorge':'FREIJO','Faveira':'FAVEIRO','Bordão':'BORDAO DE VELHO','TIMBAÚBA':'ORELHA DE MACACO','Joabotan':'JAMBOLAO','ANGICO':'ANGICO-VERMELHO','JAMELÃO':'JAMBOLAO','3 JAMBO':'JAMBO','PALMEIRAs':'PALMEIRA','IPÊ ROSA':'IPÊ','Pau-ferro':'PAU FERRO','Açaizeiro':'ACAI','Pitanga':'PITANGUEIRA','Cajaseira':'CAJAZEIRA','embaúba':'EMBAUBA','Pata de-vaca · Bauhinia × blakeana Dunn':'PATA DE VACA','mangueira, MANGUEIRA':'MANGUEIRA'}))assert.equal(E.resolver(de).nome,para,de);
for(const nome of E.CATALOGO)assert.equal(E.nome(nome),nome,nome);
// Duvidosos nunca são trocados sozinhos.
for(const de of ['Embauba, ipê','Planta xyz'])assert.equal(E.nome(de),de,de);
for(const de of ['','Não identificada','Árvore','Carvalho','Mulateiro · Pentaclethra macroloba (Willd.) Kuntze','Vitex quinata (Lour.) F.N.Williams'])assert.equal(E.resolver(de).situacao,'vazio',de);
const csv='\uFEFFID;ESPECIE;OBSERVACAO\r\n1;Goiti;"a;""b""\nlinha 2"\r\n2;"Embauba, ipê";x\r\n3;MANGUEIRA;\r\n',r=E.padronizarCsv(csv);
assert.equal(r.csv,'\uFEFFID;ESPECIE;OBSERVACAO\r\n1;OITI;"a;""b""\nlinha 2"\r\n2;EMBAUBA;x\r\n3;MANGUEIRA;\r\n');
assert.equal(r.trocadas,2);assert.equal(r.semNome,0);assert.deepEqual(r.conferencia[0].slice(0,3),['Embauba, ipê','EMBAUBA',1]);
const registro={id:'a',species:'Goiti'};assert.equal(E.exibir(registro).species,'OITI');assert.equal(registro.species,'Goiti','o registro original não muda');
// Pacote ZIP completo, com API simulada.
(async()=>{
 const headers=['ID','ESPECIE','LONGITUDE','LATITUDE','ALTURA','DATA','POSTE','DT BT','DT MT','DT AT','FOTO'],linha=(id,e)=>({id,values:[id,e,-67,-10,5,'29/12/2026','1','','','',''],photos:[]});
 const mensagens=[],ctx=vm.createContext({TextEncoder,TextDecoder,Uint8Array,Blob,URL,Date,console,AbortSignal,Map,Set,setTimeout,postMessage:m=>mensagens.push(m),fetch:async()=>({ok:true,status:200,json:async()=>({headers,rows:[linha('1','Goiti'),linha('2','Planta xyz')],unit:'cm',counts:{},driveAvailable:true})})});
 ctx.self=ctx;ctx.location={href:'https://x/vera-export-worker.js?v=1'};ctx.importScripts=(...files)=>{for(const f of files)vm.runInContext(fs.readFileSync(path.join(docs,f.split('?')[0]),'utf8'),ctx);};
 vm.runInContext(fs.readFileSync(path.join(docs,'vera-export-worker.js'),'utf8'),ctx);
 await ctx.onmessage({data:'x=1'});const fim=mensagens.at(-1);assert(!fim.error,fim.error);
 assert.deepEqual({...fim.especies},{semNome:1,trocadas:1});
 const zip=ctx.fflate.unzipSync(new Uint8Array(await fim.archive.arrayBuffer())),texto=new TextDecoder().decode(zip['template-vera.csv']);
 assert(texto.includes('1;OITI;-67'));assert(texto.includes('2;Planta xyz;-67'));
 const x=ctx.fflate.unzipSync(zip['template-vera.xlsx']),wb=new TextDecoder().decode(x['xl/workbook.xml']);assert(wb.includes('name="Espécies"'));
 assert(new TextDecoder().decode(x['xl/worksheets/sheet1.xml']).includes('OITI'));
 console.log('PASS: nomes do VERA no CSV, no ZIP e na exibição; duvidosos e registros originais preservados.');
})().catch(e=>{console.error(e);process.exit(1);});
