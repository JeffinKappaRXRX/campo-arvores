import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

// The live API has additional routes that are absent from the repository's base build.
export function replacePruningModule(source,pruning){
 const marker='// O inspetor recebe só os pontos de poda';
 const start=source.indexOf(marker);
 const end=source.indexOf('\nconst CENTRAL_NAME=',start);
 if(start<0||end<0||source.indexOf(marker,start+marker.length)>=0||
  !source.slice(start,end).includes('async function pruningConfirmAPI(request,env)'))
  throw Error('A seção de confirmação de poda da API publicada não foi encontrada.');
 return source.slice(0,start)+pruning.trimEnd()+'\n'+source.slice(end);
}

export function replacePruningRelease(source,pruning){
 let output=replacePruningModule(source,pruning);
 const replacements=[
  ['if(r.veraPositionOnly)return {...b,...current,','if(r.veraPositionOnly)return {...b,...current,\n   ...(r.pruningPoleChanged?{poste:t.poste}:{}),'],
  ['veraPositionOnly:r.veraPositionOnly===true,managementPosition:',
   'veraPositionOnly:r.veraPositionOnly===true,pruningPoleChanged:Boolean(r.pruningPoleCorrection),managementPosition:']
 ];
 for(const [before,after] of replacements){
  if(output.includes(after))continue;
  if(output.split(before).length!==2)throw Error('A projeção do vínculo no mapa VERA da API publicada não foi encontrada.');
  output=output.replace(before,after);
 }
 return output;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [current,output]=process.argv.slice(2);
 if(!current||!output||current===output)throw Error('Informe o arquivo da API atual e o caminho de saída.');
 const [source,pruning]=await Promise.all([
  fs.readFile(current,'utf8'),
  fs.readFile(new URL('./pruning-confirm.js',import.meta.url),'utf8')
 ]);
 await fs.writeFile(output,replacePruningRelease(source,pruning));
}
