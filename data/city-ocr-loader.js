/* Load screenshot engines only after the player selects files. */
'use strict';
const CityOCRLoader=(()=>{
  const base=new URL('.',document.currentScript.src);
  const limits=Object.freeze({files:8,fileBytes:12*1024*1024,batchBytes:48*1024*1024});
  const pending=new Map();
  function load(path,available){
    if(available())return Promise.resolve();
    if(!pending.has(path)){
      const request=new Promise((resolve,reject)=>{
        const tag=document.createElement('script');tag.src=new URL(path,base).href;
        function done(ok){
          clearTimeout(timeout);tag.onload=tag.onerror=null;
          if(ok&&available())resolve();
          else{tag.remove();reject(Error('ocr-load'))}
        }
        const timeout=setTimeout(()=>done(false),15000);
        tag.onload=()=>done(true);tag.onerror=()=>done(false);document.head.append(tag);
      }).catch(error=>{pending.delete(path);throw error});
      pending.set(path,request);
    }
    return pending.get(path);
  }
  async function details(signal){
    if(signal?.aborted)return;
    await load('city-import-ocr.js?v=stock-1',()=>typeof CityImportOCR!=='undefined');
  }
  async function stock(signal){
    await details(signal);
    if(signal?.aborted)return;
    await load('city-stock-ocr.js?v=stock-20r2',()=>typeof readStock==='function');
  }
  return Object.freeze({limits,details,stock});
})();
