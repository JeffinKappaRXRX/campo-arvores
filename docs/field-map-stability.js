(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CampoMapStability=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const MOBILE=/Android|webOS|iPhone|iPad|iPod|IEMobile|Opera Mini/i;
 function lowResource(navigatorLike={}){
  const mobile=Boolean(navigatorLike.userAgentData?.mobile)||MOBILE.test(String(navigatorLike.userAgent||''));
  const memory=Number(navigatorLike.deviceMemory),cores=Number(navigatorLike.hardwareConcurrency);
  return mobile||(Number.isFinite(memory)&&memory>0&&memory<=4)||(Number.isFinite(cores)&&cores>0&&cores<=4);
 }
 function choose({manual=null,query='',interrupted=false,navigatorLike={}}={}){
  if(interrupted||lowResource(navigatorLike))return true;
  if(manual!==null)return manual==='1';
  return new URLSearchParams(query).get('mapa')==='leve';
 }
 return {lowResource,choose};
});
