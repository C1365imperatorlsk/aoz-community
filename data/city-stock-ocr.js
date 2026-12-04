/* Browser-only adapter for the Russian inventory summary layout. */
'use strict';
const readStock=(()=>{
 const W=921,H=2048;
 function crop(img,[x,y,r,b]){
   const c=document.createElement('canvas');c.width=(r-x)*2;c.height=(b-y)*2;
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(img,x*img.width/W,y*img.height/H,(r-x)*img.width/W,(b-y)*img.height/H,0,0,c.width,c.height);
   const pixels=ctx.getImageData(0,0,c.width,c.height);
   for(let i=0;i<pixels.data.length;i+=4){
    const d=pixels.data;const bw=((d[i]*299+d[i+1]*587+d[i+2]*114)/1000)>100?0:255;
    d[i]=d[i+1]=d[i+2]=bw;
   }
   ctx.putImageData(pixels,0,0);
   return c;
 }
 return async function(files,signal,onProgress=()=>{}){
   if(files.length<1||files.length>3)throw Error('batch');
   let words,nums;const out=[],rejected=[];
   async function recognize(worker,img,rect,mode=7){
    const c=crop(img,rect);
    try{return (await CityImportOCR.runStockOCR(() => worker.recognize(c,{tessedit_pageseg_mode:String(mode)}),signal)).data.text.trim();}
    finally{c.width=c.height=0;}
   }
   try{
    words=await CityImportOCR.createStockWorker(['rus','eng'],signal);
    nums=await CityImportOCR.createStockWorker('eng',signal);
    for(const [i,file] of files.entries()){
     onProgress(i,files.length);
     let img;
     try{img=(await CityImportOCR.loadStockImage(file,signal)).picture;}
     catch{rejected.push(i+1);continue;}
     try{
      if(signal.aborted)throw signal.reason;
      if(img.width<540||img.height<1200||img.width*img.height>10000000||Math.abs(img.height/img.width-H/W)>.025){rejected.push(i+1);continue;}
      const title=await recognize(words,img,[246,524,668,584]);
      const hdr1=await recognize(words,img,[371,716,600,767]);
      const hdr2=await recognize(words,img,[645,716,846,767]);
      let type=StockOCR.identify(title,hdr1,hdr2);
      if(!type)type=StockOCR.identify(title,await recognize(words,img,[543,716,800,767]),'');
      if(!type){rejected.push(i+1);continue;}
      await CityImportOCR.runStockOCR(() => nums.setParameters({tessedit_char_whitelist:type==='speed'?'0123456789dD: ':'0123456789KMGkmg.,'}),signal);
      const rows=[];
      for(let j=0;j<5;j++){
       const y=846+147*j;
       const name=await recognize(words,img,[193,y-39,type==='balance'?398:465,y+39],6);
       const key=StockOCR.rowKey(type,name);
       if(!key)continue;
       const rect=type==='speed'?[558,y-32,818,y+35]:
       (key==='fuel'||key==='xp')?[408,y-34,558,y+35]:[650,y-34,828,y+35];
       const raw=await recognize(nums,img,rect);
       const v=type==='speed'?StockOCR.duration(raw):StockOCR.balance(raw);
       if(v)rows.push({key,v});
      }
      out.push(rows);
     }finally{img.close?.();}
    }
    onProgress(files.length,files.length);
    return {...StockOCR.merge(out),rejected};
   }finally{
    if(words)await words.terminate().catch(()=>{});
    if(nums)await nums.terminate().catch(()=>{});
   }
 };
})();
