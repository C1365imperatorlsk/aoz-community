/* Experimental local video frame extraction. No network or persistence. */
const CityVideoImport = (function createVideoImport(){
  'use strict';
  const limits=Object.freeze({bytes:150*1024*1024,seconds:60,pixels:4_000_000,interval:.5,frames:24});
  function distance(a,b){
    if(a.length!==b.length||!a.length)throw Error('video-signature');
    let sum=0,changed=0;
    for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);sum+=d;if(d>12)changed++;}
    return {mean:sum/a.length,changed:changed/a.length};
  }
  function same(a,b){const d=distance(a,b);return d.mean<=1.2&&d.changed<=.012;}
  function select(samples){
    const unique=[];
    for(const s of samples){
      const i=unique.findIndex(u=>same(u.signature,s.signature));
      if(i<0)unique.push(s);
      else if(s.quality>unique[i].quality)unique[i]=s;
    }
    const ordered=unique.sort((a,b)=>a.time-b.time);
    if(ordered.length<=limits.frames)return {selected:ordered,unique:ordered.length,truncated:false};
    const selected=Array.from({length:limits.frames},(_,i)=>ordered[Math.round(i*(ordered.length-1)/(limits.frames-1))]);
    return {selected,unique:ordered.length,truncated:true};
  }

  // Experimental, portrait Details list only: compare horizontal text gradients
  // over the scrolling body. The conservative default selector stays unchanged.
  function scrollSignature(rgba){
    const width=180, cols=39, rows=335, out=new Int16Array(rows*cols);
    function gray(p){return (rgba[p]*77+rgba[p+1]*150+rgba[p+2]*29)>>8;}
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
      const p=((y+40)*width+9+x*3)*4;
      out[y*cols+x]=gray(p+4)-gray(p);
    }
    return out;
  }
  function alignScroll(a,b){
    if(a?.length!==13065||b?.length!==13065)return null;
    const rows=335,cols=39,max=184,scores=[];let best=-1,shift=0;
    for(let d=-max;d<=max;d++){
      let xy=0,xx=0,yy=0;
      for(let y=Math.max(0,d);y<Math.min(rows,rows+d);y+=3){
        let i=y*cols,j=(y-d)*cols;
        for(let x=0;x<cols;x++){const u=a[i+x],v=b[j+x];xy+=u*v;xx+=u*u;yy+=v*v;}
      }
      const s=xx&&yy?xy/Math.sqrt(xx*yy):0;scores.push(s);
      if(s>best){best=s;shift=d;}
    }
    let other=-1;for(let i=0;i<scores.length;i++)if(Math.abs(i-max-shift)>2)other=Math.max(other,scores[i]);
    return best>=.70&&best-other>=.25?{shift,score:best}:null;
  }
  function selectScroll(samples){
    if(!samples.length)return {selected:[],groups:0};
    const groups=[[{...samples[0],pos:0,stable:0}]];
    for(let i=1;i<samples.length;i++){
      const a=alignScroll(samples[i-1].scroll,samples[i].scroll),g=groups[groups.length-1];
      if(!a){groups.push([{...samples[i],pos:0,stable:0}]);continue;}
      if(Math.abs(a.shift)<=2)g[g.length-1].stable=1;
      g.push({...samples[i],pos:g[g.length-1].pos+a.shift,stable:Math.abs(a.shift)<=2?1:0});
    }
    const chosen=[];
    const quality=s=>s.stable*100+s.quality;
    const best=items=>items.reduce((a,b)=>quality(b)>quality(a)?b:a);
    for(const g of groups){
      const ordered=g.slice().sort((a,b)=>a.pos-b.pos),end=ordered[ordered.length-1].pos;
      let a=best(ordered.filter(z=>z.pos<=ordered[0].pos+3));chosen.push(a);
      while(end-a.pos>3){
        let candidates=ordered.filter(z=>z.pos>a.pos+3&&z.pos<=a.pos+180);
        if(!candidates.length)candidates=ordered.filter(z=>z.pos>a.pos+3).slice(0,1);
        const far=candidates[candidates.length-1].pos;
        const band=end-a.pos<=180?3:55;
        a=best(candidates.filter(z=>z.pos>=far-band));chosen.push(a);
      }
    }
    return {selected:chosen.sort((a,b)=>a.time-b.time),groups:groups.length};
  }
  function retrySelection(times,duration){
    if(!Array.isArray(times)||!times.length||times.length>limits.frames||
      times.some(t=>!Number.isFinite(t)||t<0||t>=duration))throw Error('video-retry-times');
    return [...new Set(times)].sort((a,b)=>a-b);
  }

  function check(signal){if(signal?.aborted)throw new DOMException('Cancelled','AbortError');}
  function event(video,type,signal,action){
    return new Promise((resolve,reject)=>{
      check(signal);
      const finish=(error)=>{clearTimeout(timer);video.removeEventListener(type,ok);video.removeEventListener('error',bad);signal?.removeEventListener('abort',abort);error?reject(error):resolve();};
      const ok=()=>finish(),bad=()=>finish(Error('video-decode')),abort=()=>finish(new DOMException('Cancelled','AbortError'));
      const timer=setTimeout(()=>finish(Error('video-timeout')),12000);
      video.addEventListener(type,ok,{once:true});video.addEventListener('error',bad,{once:true});signal?.addEventListener('abort',abort,{once:true});
      try{action();}catch(e){finish(e);}
    });
  }
  async function extract(file,{signal,onProgress=()=>{},mode="default",retryTimes}={}){
    check(signal);
    if(!file?.size||file.size>limits.bytes)throw Error('video-size');
    const video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
    const url=URL.createObjectURL(file);
    const small=document.createElement('canvas'),full=document.createElement('canvas');
    small.width=mode==="scroll"?180:48;small.height=mode==="scroll"?400:96;
    const sc=small.getContext('2d',{willReadFrequently:true}),fc=full.getContext('2d');
    async function seek(time){
      check(signal);
      if(Math.abs(video.currentTime-time)>.005||video.readyState<2)await event(video,'seeked',signal,()=>{video.currentTime=time;});
      check(signal);
    }
    try{
      await event(video,'loadeddata',signal,()=>{video.src=url;});
      const {duration,videoWidth:w,videoHeight:h}=video;
      if(!Number.isFinite(duration)||duration<=0||duration>limits.seconds)throw Error('video-duration');
      if(!w||!h||w*h>limits.pixels)throw Error('video-dimensions');
      full.width=w;full.height=h;
      if(retryTimes!==undefined){
        const times=retrySelection(retryTimes,duration),frames=[];
        for(let i=0;i<times.length;i++){
          await seek(times[i]);fc.drawImage(video,0,0);
          const blob=await new Promise((resolve,reject)=>full.toBlob(b=>b?resolve(b):reject(Error('video-frame')),'image/png'));
          check(signal);frames.push({time:times[i],blob});onProgress({phase:'extract',done:i+1,total:times.length});
        }
        return {duration,width:w,height:h,sampled:0,unique:frames.length,truncated:false,frames,reserveTimes:[]};
      }
      const times=[];for(let t=.05;t<duration;t+=limits.interval)times.push(t);
      const last=Math.max(0,duration-.05);if(!times.length||last-times.at(-1)>.05)times.push(last);
      const samples=[];
      for(let i=0;i<times.length;i++){
        await seek(times[i]);sc.drawImage(video,0,0,small.width,small.height);
        const rgba=sc.getImageData(0,0,small.width,small.height).data,signature=new Uint8Array(small.width*small.height);
        let quality=0;
        for(let p=0;p<signature.length;p++){const k=p*4;signature[p]=(rgba[k]*77+rgba[k+1]*150+rgba[k+2]*29)>>8;if(p>=small.width)quality+=Math.abs(signature[p]-signature[p-small.width]);}
        samples.push({time:times[i],signature,quality:quality/signature.length,...(mode==="scroll"?{scroll:scrollSignature(rgba)}:{})});onProgress({phase:'sample',done:i+1,total:times.length});
      }
      const result=select(mode==="scroll"?selectScroll(samples).selected:samples),frames=[];
      for(let i=0;i<result.selected.length;i++){
        await seek(result.selected[i].time);fc.drawImage(video,0,0);
        const blob=await new Promise((resolve,reject)=>full.toBlob(b=>b?resolve(b):reject(Error('video-frame')),'image/png'));
        check(signal);frames.push({time:result.selected[i].time,blob});onProgress({phase:'extract',done:i+1,total:result.selected.length});
      }
      const extracted=new Set(frames.map(f=>f.time));
      return {duration,width:w,height:h,sampled:times.length,unique:result.unique,truncated:result.truncated,frames,reserveTimes:times.filter(t=>!extracted.has(t))};
    }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);small.width=full.width=0;}
  }
  return Object.freeze({limits,distance,select,extract,alignScroll,selectScroll,retrySelection});
})();
if(typeof module!=='undefined')module.exports=CityVideoImport;
