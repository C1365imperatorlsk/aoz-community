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
  async function extract(file,{signal,onProgress=()=>{}}={}){
    check(signal);
    if(!file?.size||file.size>limits.bytes)throw Error('video-size');
    const video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
    const url=URL.createObjectURL(file);
    const small=document.createElement('canvas'),full=document.createElement('canvas');
    small.width=48;small.height=96;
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
      const times=[];for(let t=.05;t<duration;t+=limits.interval)times.push(t);
      const last=Math.max(0,duration-.05);if(!times.length||last-times.at(-1)>.05)times.push(last);
      const samples=[];
      for(let i=0;i<times.length;i++){
        await seek(times[i]);sc.drawImage(video,0,0,48,96);
        const rgba=sc.getImageData(0,0,48,96).data,signature=new Uint8Array(48*96);
        let quality=0;
        for(let p=0;p<signature.length;p++){const k=p*4;signature[p]=(rgba[k]*77+rgba[k+1]*150+rgba[k+2]*29)>>8;if(p>=48)quality+=Math.abs(signature[p]-signature[p-48]);}
        samples.push({time:times[i],signature,quality:quality/signature.length});onProgress({phase:'sample',done:i+1,total:times.length});
      }
      const result=select(samples),frames=[];
      for(let i=0;i<result.selected.length;i++){
        await seek(result.selected[i].time);fc.drawImage(video,0,0);
        const blob=await new Promise((resolve,reject)=>full.toBlob(b=>b?resolve(b):reject(Error('video-frame')),'image/png'));
        check(signal);frames.push({time:result.selected[i].time,blob});onProgress({phase:'extract',done:i+1,total:result.selected.length});
      }
      return {duration,width:w,height:h,sampled:times.length,unique:result.unique,truncated:result.truncated,frames};
    }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);small.width=full.width=0;}
  }
  return Object.freeze({limits,distance,select,extract});
})();
if(typeof module!=='undefined')module.exports=CityVideoImport;
