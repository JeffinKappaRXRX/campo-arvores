'use strict';
const version=new URL(self.location.href).search;
importScripts('vendor/fflate.js'+version,'exports.js'+version,'especies-vera.js'+version);

const mimeExtensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const encoder=new TextEncoder();
const photoKey=(id,photo)=>id+':'+(photo.veraId?'vera:'+photo.veraId:photo.asset);
// Parque inteiro: o ZIP é dividido em partes de até ~700 MB; cada parte já sai para download e libera a memória.
const maxPartBytes=700*1024*1024;

async function request(path,body){
 const response=await fetch(path,{
  credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(120000),
  ...(body&&{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 });
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data)throw Error(data?.error||'Falha ao baixar os dados da exportação ('+response.status+').');
 return data;
}

function csvCell(value){
 let text=String(value??'');
 if(typeof value!=='number'&&/^[=+\-@]/.test(text))text="'"+text;
 return /[;"\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
}

// `source` é a consulta da extração completa ou {path} de uma extração de árvores novas ou já registrada.
async function exportPackage(source){
 const data=await request(typeof source==='string'?'/api/control/export?'+source:source.path),{headers,rows,unit,counts,driveAvailable}=data;
 if(data.base&&!rows.length)return {total:0,pendentes:data.pendentes};
 const photoColumn=headers.indexOf('FOTO'),sheets=[
  {name:'Template VERA',headers,rows:[],links:[],dateColumns:new Set([headers.indexOf('DATA')])},
  {name:'Fotos',headers:['ID do cadastro','POSTE','Nome da foto','Arquivo no ZIP','Pasta ou foto na origem','Situação'],rows:[],links:[]}
 ];
 const [template,photos]=sheets;
 let saved=0,remote=0,missing=0,noPhotos=0,size=0,processed=0;
 let zip,part=0;
 function startPart(){
  const chunks=[];part++;size=0;
  zip=new fflate.Zip((error,chunk,done)=>{
   if(error)throw error;
   chunks.push(new Blob([chunk]));
   if(done)zip.archive=new Blob(chunks,{type:'application/zip'});
  });
 }
 function closePart(final){
  const current=zip;current.end();
  if(!final)postMessage({part:{index:part,archive:current.archive}});
  return current.archive;
 }
 startPart();
 function add(path,data,keep){
  if(!keep&&size&&size+data.byteLength>maxPartBytes){closePart(false);startPart();}
  size+=data.byteLength;
  const entry=new fflate.ZipPassThrough(path);
  zip.add(entry);
  entry.push(data,true);
 }
 function addPhoto(row,image,index){
  const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image||'');
  if(!match)return '';
  const folder='fotos/arvore-'+String(row.id).replace(/[^a-zA-Z0-9_-]/g,'_'),filename=String(index+1).padStart(2,'0')+'.'+mimeExtensions[match[1]];
  const path=folder+'/'+filename;
  add(path,Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0)));
  return path;
 }
 const localLink=(sheet,row,column,path)=>sheet.links.push({row,column,target:path.replaceAll('/','\\')});
 const externalLink=(sheet,row,column,target)=>sheet.links.push({row,column,target});
 for(let offset=0;offset<rows.length;){
  const batch=[],refs=[];
  do {
   const row=rows[offset];
   const assets=row.photos.filter(photo=>photo.asset||photo.veraId).map(photo=>photo.veraId?{id:'vera-'+photo.veraId,veraId:photo.veraId}:{id:row.id,asset:photo.asset});
   if(batch.length&&refs.length+assets.length>12)break;
   batch.push(row);
   refs.push(...assets);
   offset++;
  }while(offset<rows.length&&batch.length<20);
  const images=new Map();
  for(let i=0;i<refs.length;i+=12){
   const result=await request('/api/control/export/photos',{photos:refs.slice(i,i+12)});
   for(const photo of result.photos)images.set(photoKey(photo.id,photo),photo.image);
  }
  for(const row of batch){
   const folder=row.values[photoColumn]||'',values=row.values.slice();
   let first='';
   if(!row.photos.length){
    noPhotos++;
    if(folder){
     photos.links.push({row:photos.rows.length,column:4,target:folder});
     photos.rows.push([row.id,values[6],'','',folder,'Pasta de origem']);
    }
   }
   for(const [i,p] of row.photos.entries()){
    const path=addPhoto(row,images.get(photoKey(p.veraId?'vera-'+p.veraId:row.id,p)),i),link=p.url||folder;
    if(path){saved++;first||=path;}
    else if(link)remote++;
    else missing++;
    const index=photos.rows.length;
    photos.rows.push([row.id,values[6],p.name,path,link,path?'Incluída no ZIP':link?'Link externo':'Arquivo indisponível']);
    if(path)localLink(photos,index,3,path);
    if(link)externalLink(photos,index,4,link);
   }
   if(first){
    values[photoColumn]=first;
    localLink(template,template.rows.length,photoColumn,first);
   }else if(folder)externalLink(template,template.rows.length,photoColumn,folder);
   template.rows.push(values);
   processed++;
  }
  postMessage({progress:{processed,total:rows.length,saved}});
 }
 // ESPECIE sai com o nome popular exato do VERA; a aba Espécies mostra o que foi trocado e o que falta.
 const especies=CampoEspecies.padronizarLinhas(headers,template.rows);
 template.rows=especies.rows;
 sheets.push({name:'Espécies',headers:['Nome no ÁRBORA','Nome no VERA','Árvores','Situação'],rows:especies.conferencia,links:[]});
 add('template-vera.xlsx',CampoExports.workbook(sheets),true);
 const csv='\uFEFF'+[headers,...template.rows].map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
 add('template-vera.csv',encoder.encode(csv),true);
 const info=[
  ...(part>1?['Este pacote saiu em '+part+' partes (ZIP). Extraia TODAS as partes na MESMA pasta: as fotos de cada parte se juntam na pasta fotos/ e a planilha desta última parte abre todas elas.']:[]),
  'Extraia o ZIP inteiro antes de abrir template-vera.xlsx.',
  'Na aba Template VERA, FOTO abre a primeira foto local da árvore, quando incluída.',
  'Na aba Fotos, cada linha contém o link individual da foto e o endereço de origem quando disponível.',
  'Mantenha a planilha na mesma pasta de fotos/ para os links relativos continuarem funcionando.',
  'Fotos históricas com cópia local são miniaturas VERA. A aba Fotos mantém o link do original, quando disponível.',
  'Registros com fotos disponíveis apenas por link precisam de internet e da permissão da pasta de origem.',
  'O CSV mantém os mesmos campos do template. Os caminhos locais só funcionam junto da pasta extraída.',
  'A coluna ESPECIE sai com o nome do VERA. A aba Espécies mostra o nome original e as árvores ainda sem nome igual no VERA: '+especies.semNome+'.',
  'Unidade de DT BT, DT MT e DT AT: '+unit+'.',
  'Fotos incluídas: '+saved+'. Só por link: '+remote+'. Arquivos indisponíveis: '+missing+'. Cadastros sem fotos listadas: '+noPhotos+'.',
  ...(!driveAvailable?['O índice do Google Drive não respondeu. O pacote foi montado com os dados disponíveis no VERA e na base central.']:[])
 ];
 add('LEIA-ME.txt',encoder.encode(info.join('\r\n')),true);
 const archive=closePart(true);
 return {archive,parts:part,saved,remote,missing,noPhotos,total:rows.length,counts,driveAvailable,especies:{semNome:especies.semNome,trocadas:especies.trocadas},...(data.base&&{registro:{base:data.base,headers,unit,rows}})};
}

onmessage=async ({data})=>{
 try{postMessage(await exportPackage(data));}
 catch(error){postMessage({error:error.message});}
};
