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
  function select(samples,maxFrames=limits.frames){
    if(!Number.isInteger(maxFrames)||maxFrames<2||maxFrames>limits.frames)throw Error('video-frame-budget');
    const unique=[];
    for(const s of samples){
      // A mostly unchanged light background can hide short changed labels
      // and values. Scroll candidates also need similar local text gradients.
      // The original non-scroll signature policy and hard frame cap stay intact.
      const i=unique.findIndex(u=>same(u.signature,s.signature)&&
        !(u.scroll?.length===13065&&s.scroll?.length===13065&&distance(u.scroll,s.scroll).changed>.004));
      if(i<0)unique.push(s);
      else if(s.quality>unique[i].quality)unique[i]=s;
    }
    const ordered=unique.sort((a,b)=>a.time-b.time);
    if(ordered.length<=maxFrames)return {selected:ordered,unique:ordered.length,truncated:false};
    const selected=Array.from({length:maxFrames},(_,i)=>ordered[Math.round(i*(ordered.length-1)/(maxFrames-1))]);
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
  // Visual priority only, not a screen classifier or evidence of a stat value.
  // The experimental threshold is calibrated on a light portrait Details screen.
  function detailsLike(signature){
    if(signature?.length!==180*400)return false;
    let count=0;
    for(let y=50;y<355;y++)for(let x=9;x<171;x++){
      const value=signature[y*180+x];if(value>100&&value<235)count++;
    }
    return count/(305*162)>=.75;
  }
  function prioritizeSamples(samples,enabled){
    const candidates=enabled?samples.filter(s=>detailsLike(s.signature)):[];
    const gated=candidates.length>=2&&candidates.length<samples.length;
    const candidateTimes=candidates.map(s=>s.time);
    const candidateSet=new Set(candidateTimes);
    return {primary:gated?candidates:samples,gated,candidateTimes,
      deferredTimes:gated?samples.filter(s=>!candidateSet.has(s.time)).map(s=>s.time):[]};
  }
  function fallbackTimes(pool,used,count){
    const chosen=[],excluded=new Set(used);
    const candidates=[...new Set(pool)].filter(t=>Number.isFinite(t)&&!excluded.has(t)).sort((a,b)=>a-b);
    while(candidates.length&&chosen.length<count){
      const anchors=[...used,...chosen].filter(Number.isFinite);
      const distance=t=>anchors.length?Math.min(...anchors.map(a=>Math.abs(t-a))):0;
      const next=anchors.length?candidates.reduce((a,b)=>distance(b)>distance(a)?b:a):candidates[Math.floor(candidates.length/2)];
      chosen.push(next);candidates.splice(candidates.indexOf(next),1);
    }
    return chosen.sort((a,b)=>a-b);
  }
  function retrySelection(times,duration){
    if(!Array.isArray(times)||!times.length||times.length>limits.frames||
      times.some(t=>!Number.isFinite(t)||t<0||t>=duration))throw Error('video-retry-times');
    return [...new Set(times)].sort((a,b)=>a-b);
  }


  // Geometry is used only to choose which reserve frame to read. A shifted
  // row position is never evidence of a characteristic or its numeric value.
  function coverageRetries({statIds,rows,observations,times,reserveTimes,reserveQuality={},sampleScroll={},count=2}){
    if(count<=0)return [];
    const rowById=new Map(rows.map(row=>[row.stat.id,row]));
    const complete=id=>Boolean(rowById.get(id)?.readings?.[0]?.entry&&!rowById.get(id)?.incomplete);
    const used=new Set(times);
    const pool=[...new Set(reserveTimes)].filter(t=>Number.isFinite(t)&&!used.has(t));
    const gaps=[];
    for(let i=1;i<statIds.length-1;i++){
      if(complete(statIds[i])||!complete(statIds[i-1])||!complete(statIds[i+1]))continue;
      const anchors=[];
      for(let f=0;f<observations.length;f++){
        if(!Number.isFinite(times[f]))continue;
        const exact=(observations[f]?.found||[]).filter(r=>r.score===1&&r.entry&&Number.isFinite(r.y));
        const get=id=>{const hits=exact.filter(r=>r.stat.id===id);return hits.length===1?hits[0]:null;};
        const before=get(statIds[i-1]),after=get(statIds[i+1]);
        let y;
        // Exact adjacent anchors on one frame give the strongest location hint.
        if(before&&after&&after.y-before.y>=.024&&after.y-before.y<=.24)y=(before.y+after.y)/2;
        // At a viewport edge, estimate one row from two adjacent visible
        // anchors on the same side. Do not extrapolate further than one row.
        else if(after&&i+2<statIds.length){
          const next=get(statIds[i+2]),step=next?next.y-after.y:0;
          if(step>=.018&&step<=.12)y=after.y-step;
        }else if(before&&i>=2){
          const prev=get(statIds[i-2]),step=prev?before.y-prev.y:0;
          if(step>=.018&&step<=.12)y=before.y+step;
        }
        if(Number.isFinite(y)&&y>=.015&&y<=.99)anchors.push({t:times[f],y,both:Boolean(before&&after)});
      }
      if(anchors.length)gaps.push({id:statIds[i],anchors});
    }
    if(!gaps.length)return [];
    const options=new Map();
    for(const gap of gaps){
      for(const t of pool){
        let best=null;
        for(const a of gap.anchors){
          const dt=Math.abs(t-a.t);
          if(dt>2.5)continue;
          const aligned=sampleScroll[a.t]&&sampleScroll[t]?alignScroll(sampleScroll[a.t],sampleScroll[t]):null;
          const y=aligned?a.y-aligned.shift/400:a.y;
          // Prefer an actual shift into the body of the screen over a sharp
          // frame at an edge. A poor alignment remains a temporal fallback.
          if(aligned&&(y<.105||y>.94))continue;
          const score=(aligned?4:0)+(a.both?1:0)+
            (aligned?Math.min(y-.105,.94-y)*5:0)-dt*.45+
            Math.min(20,Math.max(0,Number(reserveQuality[t])||0))*.015;
          if(!best||score>best.score)best={t,score,y,aligned:Boolean(aligned)};
        }
        if(best){
          if(!options.has(gap.id))options.set(gap.id,[]);
          options.get(gap.id).push(best);
        }
      }
    }
    const chosen=[],served=new Set();
    while(chosen.length<count){
      const available=[...options].flatMap(([id,items])=>items
        .filter(item=>!chosen.some(old=>old.t===item.t))
        .map(item=>({...item,id,rank:item.score+(served.has(id)?0:10)-
          (chosen.some(old=>old.id===id&&Math.abs(old.t-item.t)<.75)?1.5:0)})));
      if(!available.length)break;
      available.sort((a,b)=>b.rank-a.rank||a.t-b.t);
      const best=available[0];chosen.push(best);served.add(best.id);
    }
    return chosen.map(item=>item.t).sort((a,b)=>a-b);
  }
  // Rank alternate timestamps near uncertain rows or gaps between known dictionary rows.
  // Time is only a selection heuristic: OCR must verify labels and all values independently.
  function planRetries({statIds,rows,observations,times,reserveTimes,reserveQuality={},sampleScroll={},used=[],count=2}){
    const usedSet=new Set([...times,...used]);
    const pool=[...new Set(reserveTimes)].filter(t=>Number.isFinite(t)&&!usedSet.has(t)).sort((a,b)=>a-b);
    if(!pool.length||count<=0)return [];
    const quality=t=>Number.isFinite(reserveQuality[t])?reserveQuality[t]:0;
    // Compare only nearby timestamps; sharpness cannot establish that a row is present.
    function nearby(anchors,exclude=[],direction=0,center=0){
      const candidates=pool.filter(t=>!exclude.includes(t)&&(!direction||Math.sign(t-center)===direction))
        .map(t=>({t,d:Math.min(...anchors.map(a=>Math.abs(t-a)))})).filter(v=>v.d<=1.5);
      if(!candidates.length)return undefined;
      const nearest=Math.min(...candidates.map(v=>v.d));
      return candidates.filter(v=>v.d<=nearest+.5).sort((a,b)=>quality(b.t)-quality(a.t)||a.d-b.d||b.t-a.t)[0].t;
    }
    const map=new Map(rows.map(row=>[row.stat.id,row]));
    const hits=new Map(),unreadable=new Map();
    for(let i=0;i<observations.length;i++){
      if(!Number.isFinite(times[i]))continue;
      for(const row of observations[i]?.found||[]){
        if(row.score>=.85&&(!row.entry||map.get(row.stat.id)?.incomplete)){
          if(!unreadable.has(row.stat.id))unreadable.set(row.stat.id,[]);
          unreadable.get(row.stat.id).push(times[i]);
        }
        if(!row.entry||row.score<.9)continue;
        if(!hits.has(row.stat.id))hits.set(row.stat.id,[]);
        hits.get(row.stat.id).push(times[i]);
      }
    }
    // Recognized labels locate a possible missing value. A fuzzy label is only a search hint, never evidence for saving.
    // Probe both sides of that frame before spending the budget on already
    // complete but uncorroborated values. No numeric guess is made.
    const missingAnchors=statIds.filter(id=>unreadable.has(id)&&
      (!map.get(id)?.readings?.[0]?.entry||map.get(id)?.incomplete)).map(id=>unreadable.get(id));
    if(missingAnchors.length){
      const chosen=[];
      for(const anchors of missingAnchors){
        if(chosen.length>=count)break;
        const choice=nearby(anchors,chosen);
        if(choice!==undefined)chosen.push(choice);
      }
      if(missingAnchors.length===1&&chosen.length<count&&chosen.length){
        const center=missingAnchors[0].reduce((a,b)=>Math.abs(b-chosen[0])<Math.abs(a-chosen[0])?b:a);
        const direction=Math.sign(chosen[0]-center);
        const opposite=nearby([center],chosen,-direction,center);
        if(opposite!==undefined)chosen.push(opposite);
      }
      if(chosen.length)return chosen.sort((a,b)=>a-b);
    }
    const coverage=coverageRetries({statIds,rows,observations,times,reserveTimes:pool,reserveQuality,sampleScroll,count});
    if(coverage.length)return coverage;
    const seen=statIds.map((id,i)=>hits.has(id)?i:-1).filter(i=>i>=0);
    const targets=[];
    for(let i=0;i<statIds.length;i++){
      const id=statIds[i],row=map.get(id),own=hits.get(id)||[];
      if(row?.readings?.[0]?.entry&&!row.review)continue;
      if(own.length){targets.push({anchors:own,weight:row?.incomplete?4:row?.conflict?3:1,offset:1});continue;}
      // For a partial recording do not chase every unrecorded category.
      // Only gaps bracketed by observed rows, or one immediate edge neighbor.
      if(!seen.length||i<seen[0]-1||i>seen[seen.length-1]+1)continue;
      const left=seen.filter(j=>j<i).at(-1),right=seen.find(j=>j>i);
      const a=left===undefined?[]:hits.get(statIds[left]),b=right===undefined?[]:hits.get(statIds[right]);
      let anchors=[];
      if(a.length&&b.length){
        let best=[a[0],b[0]];
        for(const x of a)for(const y of b)if(Math.abs(x-y)<Math.abs(best[0]-best[1]))best=[x,y];
        anchors=[(best[0]+best[1])/2,...best];
      }else anchors=[...a,...b];
      if(anchors.length)targets.push({anchors,weight:3,offset:.75,bracketedGap:left!==undefined&&right!==undefined});
    }
    if(!targets.length&&!seen.length){
      // Initial frames can show a menu before the actual list.
      const mid=pool[Math.floor(pool.length/2)];
      return [mid,...pool.filter(t=>t!==mid).sort((a,b)=>Math.min(...times.map(x=>Math.abs(b-x)))-Math.min(...times.map(x=>Math.abs(a-x))))].slice(0,count);
    }
    if(!targets.length)return [];
    const out=[];
    const score=(t,target)=>target.weight*Math.max(...target.anchors.map(a=>1/(1+Math.abs(Math.abs(t-a)-target.offset))));
    const remaining=targets.slice();
    while(out.length<count&&pool.length&&remaining.length){
      // A bracketed gap has no value to review. Spend the next reserve frame
      // there rather than letting many complete, unchecked rows outvote it.
      // Only prioritize candidates within 1.5 seconds of a known gap anchor.
      const gaps=remaining.filter(target=>target.bracketedGap);
      const nearGap=(t,target)=>target.bracketedGap&&target.anchors.some(a=>Math.abs(t-a)<=1.5);
      const preferred=pool.filter(t=>gaps.some(target=>nearGap(t,target)));
      const candidates=preferred.length?preferred:pool;
      const active=preferred.length?gaps:remaining;
      const ranked=candidates.map(t=>({t,score:active.reduce((sum,target)=>sum+score(t,target),0)/(out.some(x=>Math.abs(t-x)<.9)?2:1)}))
        .sort((a,b)=>b.score-a.score||a.t-b.t);
      const choice=ranked[0].t;out.push(choice);pool.splice(pool.indexOf(choice),1);
      const strongest=remaining.map((target,i)=>({i,s:score(choice,target),priority:preferred.length&&nearGap(choice,target)?1:0})).sort((a,b)=>b.priority-a.priority||b.s-a.s)[0];
      remaining.splice(strongest.i,1);
    }
    return out.sort((a,b)=>a-b);
  }
  // Browser device hints are approximate, not free-memory measurements.
  // Unknown or constrained devices stay serial. Opt-in until device acceptance.
  function chooseWorkers({requested=1,device,preferred='en',frames=0,pixels=0,bytes=0}={}){
    const details = typeof CityImportDetails !== 'undefined' ? CityImportDetails :
      (typeof module !== 'undefined' && module.exports ? require('./city-import-details.js') : null);
    if(details?.profile(preferred)?.parallelAllowed !== true)return 1;
    if(requested===2)return 2;
    if(requested!=='auto')return 1;
    const memory=device?.deviceMemory,cores=device?.hardwareConcurrency;
    return Number.isFinite(memory)&&memory>=8&&Number.isFinite(cores)&&cores>=8&&
      frames>=4&&pixels>0&&pixels<=1500000&&bytes>0&&bytes<=40*1024*1024?2:1;
  }
  async function importDetails(file,{signal,preferred='en',game,onProgress=()=>{},retryBudget=4,screenGate=true,parallelWorkers=1,experimentalLineRecovery=false,device=typeof navigator==='undefined'?undefined:navigator}={}){
    // Use the same recognition worker across initial and reserve frames.
    const budget=Math.max(0,Math.min(6,Number.isFinite(retryBudget)?Math.floor(retryBudget):4));
    // Reserve room inside the existing hard cap for coverage-driven retries.
    const first=await extract(file,{signal,mode:'scroll',screenGate,onProgress,maxFrames:limits.frames-budget});
    const times=first.frames.map(frame=>frame.time),initialCount=times.length;
    const reserveTimes=first.reserveTimes,statIds=CityImportDetails.stats.map(stat=>stat.id);
    let remainingBudget=budget;
    let reserveUsed=0,deferredUsed=0;
    const selectedWorkers=chooseWorkers({requested:parallelWorkers,device,preferred,frames:initialCount,pixels:first.width*first.height,bytes:file.size});
    const result=await CityImportOCR.scan(first.frames.map(frame=>frame.blob),{
      signal,preferred,game,parallelWorkers:selectedWorkers,experimentalLineRecovery:experimentalLineRecovery===true,onProgress:(done,total)=>onProgress({phase:'ocr',done,total}),
      async nextVideoFrames({rows,observations,remaining}){
        if(!remainingBudget)return [];
        const count=Math.min(2,remainingBudget,remaining);
        // If the visual priority produced no valid OCR screen, probe deferred
        // portions rather than repeatedly choosing from the same wrong screen.
        let chosen=first.gated&&!observations.some(Boolean)
          ?fallbackTimes(first.deferredTimes,times,count):[];
        if(!chosen.length)chosen=planRetries({statIds,rows,observations,times,reserveTimes,reserveQuality:first.reserveQuality,sampleScroll:first.sampleScroll,count});
        // Partial recordings remain allowed. Only probe a deferred region when
        // the normal targeted retries have no useful candidate and coverage is incomplete.
        if(!chosen.length&&first.gated&&rows.filter(r=>CitySmartImport.completeEntry(r.readings[0]?.entry)).length<statIds.length)
          chosen=fallbackTimes(first.deferredTimes,times,Math.min(1,count));
        // If the initial list was truncated, use remaining capacity to probe
        // omitted primary views even if a precise missing-row anchor is absent.
        if(!chosen.length&&first.truncated&&rows.filter(r=>CitySmartImport.completeEntry(r.readings[0]?.entry)).length<statIds.length)
          chosen=fallbackTimes(first.omittedPrimaryTimes,times,count);
        if(!chosen.length)return [];
        const retry=await extract(file,{signal,mode:'scroll',retryTimes:chosen,onProgress});
        remainingBudget-=retry.frames.length;reserveUsed+=retry.frames.length;
        deferredUsed+=retry.frames.filter(frame=>first.deferredTimes.includes(frame.time)).length;
        times.push(...retry.frames.map(frame=>frame.time));
        return retry.frames.map(frame=>frame.blob);
      }
    });
    const readIds=new Set(result.rows.filter(row=>CitySmartImport.completeEntry(row.readings[0]?.entry)).map(row=>row.stat.id));
    return {...result,video:{duration:first.duration,sampled:first.sampled,initialCount,reserveUsed,
      truncated:first.truncated,gated:first.gated,candidateCount:first.candidateCount,deferredUsed,selectedWorkers,
      missingIds:statIds.filter(id=>!readIds.has(id)),
      reviewIds:result.rows.filter(row=>row.review).map(row=>row.stat.id),times}};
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
  async function extract(file,{signal,onProgress=()=>{},mode="default",retryTimes,screenGate=false,maxFrames=limits.frames}={}){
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
      const priority=prioritizeSamples(samples,screenGate&&mode==="scroll"&&h>w*1.6);
      const primary=mode==="scroll"?selectScroll(priority.primary).selected:priority.primary;
      const result=select(primary,maxFrames),frames=[];
      for(let i=0;i<result.selected.length;i++){
        await seek(result.selected[i].time);fc.drawImage(video,0,0);
        const blob=await new Promise((resolve,reject)=>full.toBlob(b=>b?resolve(b):reject(Error('video-frame')),'image/png'));
        check(signal);frames.push({time:result.selected[i].time,blob});onProgress({phase:'extract',done:i+1,total:result.selected.length});
      }
      const extracted=new Set(frames.map(f=>f.time));
      return {duration,width:w,height:h,sampled:times.length,unique:result.unique,truncated:result.truncated,
        gated:priority.gated,candidateCount:priority.candidateTimes.length,deferredTimes:priority.deferredTimes,
        frames,reserveTimes:times.filter(t=>!extracted.has(t)),
        omittedPrimaryTimes:primary.filter(s=>!extracted.has(s.time)).map(s=>s.time),
        sampleScroll:Object.fromEntries(samples.filter(s=>s.scroll).map(s=>[s.time,s.scroll])),
        reserveQuality:Object.fromEntries(samples.filter(s=>!extracted.has(s.time)).map(s=>[s.time,s.quality]))};
    }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);small.width=full.width=0;}
  }
  return Object.freeze({limits,distance,select,extract,alignScroll,selectScroll,retrySelection,planRetries,coverageRetries,importDetails,chooseWorkers,detailsLike,prioritizeSamples,fallbackTimes});
})();
if(typeof module!=='undefined')module.exports=CityVideoImport;
