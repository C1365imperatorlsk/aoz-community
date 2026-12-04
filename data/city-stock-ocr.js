/* Browser-only adapter for the inventory summary layout. */
'use strict';
const readStock=(()=>{
 const W=921,H=2048;
 function crop(img,[x,y,r,b],threshold=100,tight=false){
   const c=document.createElement('canvas');c.width=(r-x)*2;c.height=(b-y)*2;
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(img,x*img.width/W,y*img.height/H,(r-x)*img.width/W,(b-y)*img.height/H,0,0,c.width,c.height);
   const pixels=ctx.getImageData(0,0,c.width,c.height);
   let left=c.width, top=c.height, right=-1, bottom=-1;
   for(let i=0;i<pixels.data.length;i+=4){
    const d=pixels.data;const bw=((d[i]*299+d[i+1]*587+d[i+2]*114)/1000)>threshold?0:255;
    d[i]=d[i+1]=d[i+2]=bw;
    if(tight&&!bw){
     const col=(i/4)%c.width,row=Math.floor(i/4/c.width);
     left=Math.min(left,col);right=Math.max(right,col);top=Math.min(top,row);bottom=Math.max(bottom,row);
    }
   }
   ctx.putImageData(pixels,0,0);
   if(!tight||right<left||bottom-top<8)return c;
   const w=right-left+1,h=bottom-top+1,pad=16,scale=h<36?2:1;
   const out=document.createElement('canvas');out.width=w*scale+pad*2;out.height=h*scale+pad*2;
   const outCtx=out.getContext('2d');outCtx.fillStyle='#fff';outCtx.fillRect(0,0,out.width,out.height);
   outCtx.imageSmoothingEnabled=false;outCtx.drawImage(c,left,top,w,h,pad,pad,w*scale,h*scale);
   c.width=c.height=0;
   return out;
 }
 return async function(files,signal,onProgress=()=>{},language='ru'){
   if(files.length<1||files.length>3)throw Error('batch');
   let words,nums;const out=[],rejected=[];
   async function recognize(worker,img,rect,mode=7,threshold=100,tight=false){
    const c=crop(img,rect,threshold,tight);
    try{return (await CityImportOCR.runStockOCR(() => worker.recognize(c,{tessedit_pageseg_mode:String(mode)}),signal)).data.text.trim();}
    finally{c.width=c.height=0;}
   }
   try{
    const locale=CityStockGame.profiles[language];
    if(!locale)throw Error('stock-language');
    words=await CityImportOCR.createStockWorker(language==='ru'?['rus','eng']:locale.model,signal);
    nums=await CityImportOCR.createStockWorker('eng',signal);
    for(const [i,file] of files.entries()){
     onProgress(i,files.length);
     let img;
     try{img=(await CityImportOCR.loadStockImage(file,signal)).picture;}
     catch{rejected.push(i+1);continue;}
     try{
      if(signal.aborted)throw signal.reason;
      if(img.width<540||img.height<1200||img.width*img.height>10000000||Math.abs(img.height/img.width-H/W)>.025){rejected.push(i+1);continue;}
      const identify=(title,a,b)=>language==='ru'?StockOCR.identify(title,a,b):CityStockGame.identify(language,title,a,b);
      const title=await recognize(words,img,language==='ru'?[246,524,668,584]:[118,515,803,590]);
      let type=null, mirror=false;
      for(const flipped of language==='ar'?[true,false]:[false]){
       const h1=flipped?[321,708,551,777]:[332,708,611,777];
       const h2=flipped?[55,708,285,777]:[620,708,892,777];
       const first=await recognize(words,img,language==='ru'?[371,716,600,767]:h1);
       const second=await recognize(words,img,language==='ru'?[645,716,846,767]:h2);
       type=identify(title,first,second);
       if(!type&&language!=='ru'){
        const [a,b,c,d]=h1,[e,f,g,h]=h2;
        type=identify(title,await recognize(words,img,[a,b-9,c,d+7],6),await recognize(words,img,[e,f-9,g,h+7],6));
       }
       if(!type)type=identify(title,await recognize(words,img,language==='ru'?[543,716,800,767]:flipped?[51,708,394,777]:[535,708,883,777]),'');
       if(type){mirror=flipped;break;}
      }
      if(!type){rejected.push(i+1);continue;}
      await CityImportOCR.runStockOCR(() => nums.setParameters({tessedit_char_whitelist:type==='speed'?'0123456789dD: ':'0123456789KMGkmgBb.,'}),signal);
      const rows=[];
      const flip=([x,y,r,b])=>[W-r,y,W-x,b];
      for(let j=0;j<5;j++){
       const y=846+147*j;
       const label=[language==='ru'?193:137,y-39,type==='balance'?398:465,y+39];
       const labelArea=mirror?flip(label):label;
       const name=await recognize(words,img,labelArea,language==='ar'?7:6);
       let key=language==='ru'?StockOCR.rowKey(type,name):CityStockGame.row(language,type,name);
       if(!key&&language!=='ru'){
        const [l,t,r,b]=labelArea;
        key=CityStockGame.row(language,type,await recognize(words,img,[l,t-7,r,b+7],language==='ar'?6:7));
        if(!key)key=CityStockGame.row(language,type,await recognize(words,img,[l,t-3,r,b+3],13));
       }
       if(!key){
        const labelKey=raw=>language==='ru'?StockOCR.rowKey(type,raw):CityStockGame.row(language,type,raw);
        const recovered=new Set();
        for(const [mode,threshold] of [[7,130],[7,165],[13,105]]){
         const candidate=labelKey(await recognize(words,img,labelArea,mode,threshold,true));
         if(candidate)recovered.add(candidate);
        }
        if(recovered.size===1)key=[...recovered][0];
       }
       if(!key)continue;
       const rect=type==='speed'?[558,y-32,818,y+35]:
       (key==='fuel'||key==='xp')?[408,y-34,558,y+35]:[650,y-34,828,y+35];
       const area=mirror?flip(rect):rect;
       const parse=type==='speed'?StockOCR.duration:StockOCR.balance;
       let v;
       if(language==='ru')v=parse(await recognize(nums,img,area));
       else {
        const nativeRaw=await recognize(words,img,area);
        const native=parse(nativeRaw);
        const latin=parse(await recognize(nums,img,area));
        const [x,t,r,b]=area;
        const same=(a,c)=>a&&c&&a.n===c.n&&a.approx===c.approx;
        if(same(native,latin))v=native;
        else if(native){
         const variant=parse(await recognize(words,img,[x-9,t-4,r+9,b+4]));
         // The Latin whitelist can drop a localized unit, so require two native reads for those values.
         if(same(native,variant)&&(!latin||/[^\x00-\x7F]/u.test(native.text)))v=native;
        }else if(latin){
         // ASCII readings may supplement a language model that misreads Latin
         // unit letters. Do not drop visible local magnitude signs or take a
         // bare number when some units may have disappeared.
         const variant=parse(await recognize(nums,img,[x-9,t-4,r+9,b+4]));
         const localGlyphs=/[٠-٩۰-۹๐-๙万萬億亿만억]/u.test(nativeRaw);
         if((latin.approx||type==='speed')&&same(latin,variant)&&!localGlyphs)v=latin;
        }
       }
       if(!v){
        // An exact localized read keeps its unit; a whitelist must not silently
        // turn an unreadable magnitude suffix into an integer.
        const candidates=[];
        for(const threshold of [125,165]){
         const native=parse(await recognize(words,img,area,7,threshold,true));
         if(native)candidates.push(native);
        }
        if(candidates.length===2&&candidates[0].n===candidates[1].n&&candidates[0].approx===candidates[1].approx)v=candidates[0];
       }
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
