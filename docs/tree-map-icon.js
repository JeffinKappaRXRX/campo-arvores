'use strict';
const CampoTreeMapIcon=(()=>{
 const single='M12 2L5 11h3l-4 6h6v5h4v-5h6l-4-6h3Z';
 const group='M5 3 1 9h2L0 14h4v3h2v-3h3L6 9h3ZM19 3l-4 6h3l-3 5h3v3h2v-3h4l-3-5h2ZM12 5l-5 8h2l-4 6h5v4h4v-4h5l-4-6h2Z';
 function grouped(record,vera=false){
  const value=String(record.grouped??'').trim().toLowerCase();
  return ['sim','s','true','1'].includes(value)||(!value&&vera&&Number(record.qtd)>1);
 }
 const path=isGroup=>isGroup?group:single;
 const svg=(isGroup,fill='currentColor',stroke='')=>'<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="'+path(isGroup)+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="1.4" stroke-linejoin="round"':'')+'/></svg>';
 return {grouped,path,svg};
})();
