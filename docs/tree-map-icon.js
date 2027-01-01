'use strict';
const CampoTreeMapIcon=(()=>{
 const single='M12 2L5 11h3l-4 6h6v5h4v-5h6l-4-6h3Z';
 const group='M5 3 1 9h2L0 14h4v3h2v-3h3L6 9h3ZM19 3l-4 6h3l-3 5h3v3h2v-3h4l-3-5h2ZM12 5l-5 8h2l-4 6h5v4h4v-4h5l-4-6h2Z';
 // Limpeza de faixa (roço e abertura) e trepadeira: touceira, para não confundir com poda de árvore.
 const faixa='M11 22V13C11 8 9 5 6 2c1 4 1 8 1 11C5.500 10 3 8.500 0.500 8c3 3.500 4 8 4 14ZM13 22V13C13 8 15 5 18 2c-1 4-1 8-1 11C18.500 10 21 8.500 23.500 8c-3 3.500-4 8-4 14Z';
 const limpeza=record=>/^(LIMPEZA DE FAIXA|TREPADEIRA)\b/.test(String(record.species??record.especies??'').trim().toUpperCase());
 function grouped(record,vera=false){
  const value=String(record.grouped??'').trim().toLowerCase();
  return ['sim','s','true','1'].includes(value)||(!value&&vera&&Number(record.qtd)>1);
 }
 // 'faixa' para limpeza; senão true/false de agrupada. Serve direto em path(), svg() e no carimbo do mapa.
 const kind=(record,vera=false)=>limpeza(record)?'faixa':grouped(record,vera);
 const label=k=>k==='faixa'?'Limpeza · ':k?'Agrupamento de árvores · ':'';
 const path=k=>k==='faixa'?faixa:k?group:single;
 const svg=(isGroup,fill='currentColor',stroke='')=>'<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="'+path(isGroup)+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="1.4" stroke-linejoin="round"':'')+'/></svg>';
 return {grouped,limpeza,kind,label,path,svg};
})();
