'use strict';
// Experimental independent digit recognizer. No game images, font files or
// player data. This diagnostic must NOT be loaded by the application.
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const fonts=['DejaVu Sans','Noto Sans Arabic','Noto Naskh Arabic','Amiri','Noto Kufi Arabic','FreeSerif'];
const heldOut=['DejaVu Sans Mono','Noto Sans Arabic UI','Noto Naskh Arabic UI','FreeMono'];
const unseen=['Noto Nastaliq Urdu','Amiri Quran','DejaVu Sans Condensed','Noto Sans Arabic UI'];
// Compare candidates without replacing the existing baseline or enabling production OCR.
const mode=process.argv[2]||'baseline';
assert(['baseline','script','strict'].includes(mode),'Choose baseline, script or strict');
async function main(){
  for(const font of new Set([...fonts,...heldOut,...unseen])){
    const actual=execFileSync('fc-match',['-f','%{family}',font],{encoding:'utf8'}).split(',');
    assert(actual.includes(font),'Missing font: '+font);
  }
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage();
    await page.setContent('<html></html>');
    const cases=await page.evaluate(async ({fonts,heldOut,unseen,mode})=>{
      const chars='0123456789٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹+-−.,٫٬%٪';
      const normalizeChar=c=>/[٠-٩]/.test(c)?String(c.charCodeAt(0)-1632):/[۰-۹]/.test(c)?String(c.charCodeAt(0)-1776):({'−':'-','٫':'.','٪':'%','٬':','}[c]||c);
      function raster(value,font,size=64,weight=400){
        const c=document.createElement('canvas');c.width=Math.max(180,Math.ceil(size*(value.length+2)));c.height=Math.ceil(size*2.2);
        const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
        ctx.fillStyle='#000';ctx.font=weight+' '+size+'px "'+font+'"';ctx.textBaseline='alphabetic';ctx.direction='ltr';
        ctx.fillText(value,Math.ceil(size*.3),Math.ceil(size*1.5));return c;
      }
      function mask(canvas){
        const {width:w,height:h}=canvas,d=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
        const bits=new Uint8Array(w*h);let l=w,r=-1,t=h,b=-1;
        for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=i*4;if(d[k]+d[k+1]+d[k+2]<420){bits[i]=1;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}}
        return {w,h,bits,l,r,t,b};
      }
      function box(m,l,r){let t=m.h,b=-1;for(let y=m.t;y<=m.b;y++)for(let x=l;x<=r;x++)if(m.bits[y*m.w+x]){t=Math.min(t,y);b=Math.max(b,y);}return {l,r,t,b};}
      function features(m,b){
        const w=b.r-b.l+1,h=b.b-b.t+1;if(w<1||h<1)return null;
        const n=24,v=new Float32Array(n*n);
        for(let y=0;y<n;y++)for(let x=0;x<n;x++){let sum=0;for(let sy=0;sy<3;sy++)for(let sx=0;sx<3;sx++)
          sum+=m.bits[(b.t+Math.min(h-1,Math.floor((y+(sy+.5)/3)*h/n)))*m.w+b.l+Math.min(w-1,Math.floor((x+(sx+.5)/3)*w/n))];v[y*n+x]=sum/9;}
        return {v,aspect:w/h,height:h/(m.b-m.t+1),center:((b.t+b.b)/2-m.t)/(m.b-m.t+1),w,h};
      }
      function build(fonts){
        const templates=[];
        for(const font of fonts)for(const weight of [400,700])for(const size of [24,36,52,64]){
          const references=mode==='baseline'
            ? [{text:'+٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹0123456789٫٪',chars}]
            : ['0123456789','٠١٢٣٤٥٦٧٨٩','۰۱۲۳۴۵۶۷۸۹'].map(digits=>({
                text:'+'+digits+(digits[0]==='0'?'.%':'٫٪'),
                chars:digits+(digits[0]==='0'?'+-−.,%':'+-−٫٬٪')
              }));
          for(const reference of references){
            const ref=mask(raster(reference.text,font,size,weight));
            for(const c of reference.chars){const m=mask(raster(c,font,size,weight));if(m.r<m.l)continue;
              const f=features({...m,t:ref.t,b:ref.b},m);templates.push({...f,raw:c,value:normalizeChar(c),font,weight});}
          }
        }return templates;
      }
      function distance(a,b){
        let diff=0,ink=0;for(let i=0;i<a.v.length;i++){diff+=Math.abs(a.v[i]-b.v[i]);ink+=Math.max(a.v[i],b.v[i]);}
        return diff/Math.max(1,ink)+.19*Math.min(2,Math.abs(Math.log(a.aspect/b.aspect)))+.4*Math.abs(a.height-b.height)+.24*Math.abs(a.center-b.center);
      }
      function read(canvas,templates,{maxCost=.42,margin=.045}={}){
        const m=mask(canvas);if(m.r<m.l||m.b-m.t<12)return null;
        const groups=[];let start=-1;
        for(let x=m.l;x<=m.r+1;x++){let count=0;if(x<=m.r)for(let y=m.t;y<=m.b;y++)count+=m.bits[y*m.w+x];
          if(count&&start<0)start=x;if(!count&&start>=0){groups.push([start,x-1]);start=-1;}}
        if(!groups.length||groups.length>35)return null;
        const dp=Array.from({length:groups.length+1},()=>[]);dp[0]=[{raw:'',cost:0,parts:0,weak:0}];
        for(let i=0;i<groups.length;i++){
          if(!dp[i].length)continue;
          for(let j=i;j<Math.min(groups.length,i+3);j++){
            const f=features(m,box(m,groups[i][0],groups[j][1]));if(!f)continue;
            const scores=new Map();
            for(const t of templates){if(j>i&&t.value!=='%')continue;const d=distance(f,t),prev=scores.get(t.value);if(!prev||d<prev.d)scores.set(t.value,{d,t});}
            const best=[...scores.values()].sort((a,b)=>a.d-b.d).slice(0,3);
            for(const q of best){
              if(q.d>maxCost)continue;
              const competitor=[...scores.values()].filter(s=>s.t.value!==q.t.value).sort((a,b)=>a.d-b.d)[0];
              for(const prev of dp[i]){const raw=prev.raw+q.t.value;
                // The strict experiment retains invalid alternatives rather than forcing a legal number.
                if(mode==='strict' ? raw.length>20 : !/^[+-]?\d*(?:\.\d*)?%?$/.test(raw))continue;
                dp[j+1].push({raw,cost:prev.cost+q.d,parts:prev.parts+1,weak:prev.weak+Number(competitor&&competitor.d-q.d<margin)});}
            }
            dp[j+1]=dp[j+1].sort((a,b)=>a.cost-b.cost).filter((x,k,all)=>all.findIndex(y=>y.raw===x.raw)===k).slice(0,12);
          }
        }
        const valid=raw=>/^[+-]\d+(?:\.\d+)?%$/.test(raw);
        const candidates=dp.at(-1).filter(x=>mode==='strict'||valid(x.raw)).sort((a,b)=>a.cost-b.cost);
        if(!candidates.length)return null;const a=candidates[0],b=candidates[1];
        const invalid=mode==='strict'?candidates.find(x=>!valid(x.raw)):null;
        const invalidMargin=invalid?invalid.cost-a.cost:null;
        return {raw:a.raw,cost:a.cost/a.parts,weak:a.weak,margin:b?b.cost-a.cost:null,invalidMargin,
          accepted:valid(a.raw)&&a.weak===0&&(!b||b.cost-a.cost>=margin)&&(invalidMargin===null||invalidMargin>=2*margin)};
      }
      const templates=build(fonts),cases=[];
      const samples=['+24.5%','+8.125%','+9.4%','+123.4%','-56.7%','+987.6%','-10.09%','+40.03%','+0.1%','+111.11%','-789.45%','+650.22%'];
      for(const font of [...fonts,...heldOut])for(const size of [26,44])for(const s of samples){
        const value=s.replace(/\d/g,x=>'٠١٢٣٤٥٦٧٨٩'[+x]).replace('.','٫').replace('%','٪');
        const result=read(raster(value,font,size),templates);
        cases.push({font,size,expected:s,result,category:result?.accepted?(result.raw===s?'correct':'wrong'):'rejected'});
      }
      // Separate numbers and sizes, including font families not used for templates.
      const validation=[];
      for(const font of unseen)for(const size of [18,33,57])for(const s of ['+37.2%','-102.06%','+504.9%','-83.17%','+269.8%','+0.56%']){
        const value=s.replace(/\d/g,x=>'٠١٢٣٤٥٦٧٨٩'[+x]).replace('.','٫').replace('%','٪');
        const result=read(raster(value,font,size),templates);
        validation.push({font,size,expected:s,result,category:result?.accepted?(result.raw===s?'correct':'wrong'):'rejected'});
      }
      // Fresh inputs: three numeral scripts, smaller text, compression and blur.
      const stress=[],negative=[];
      const fontsTest=['Amiri','Noto Kufi Arabic','Noto Sans Arabic UI','DejaVu Sans Condensed'];
      const toScript=(s,script)=>script==='western'?s:s.replace(/\d/g,x=>(script==='eastern'?'٠١٢٣٤٥٦٧٨٩':'۰۱۲۳۴۵۶۷۸۹')[+x]).replace('.','٫').replace('%','٪');
      async function degrade(canvas,kind){
        const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;
        const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
        if(kind==='blur')ctx.filter='blur(0.55px)';
        ctx.drawImage(canvas,0,0);
        if(kind==='jpeg'){const img=new Image();img.src=c.toDataURL('image/jpeg',.35);await img.decode();ctx.drawImage(img,0,0);}
        return c;
      }
      for(const font of fontsTest)for(const script of ['western','eastern','persian'])for(const kind of ['jpeg','blur'])for(const expected of ['-27.64%','+305.18%','+68.09%','-0.125%']){
        const result=read(await degrade(raster(toScript(expected,script),font,22),kind),templates);
        stress.push({font,script,kind,expected,result,category:result?.accepted?(result.raw===expected?'correct':'wrong'):'rejected'});
      }
      // Never infer a missing percent sign or silently repair an extra decimal point.
      for(const font of fontsTest)for(const script of ['western','eastern','persian'])for(const raw of ['+25.4','+42..5%']){
        const result=read(raster(toScript(raw,script),font,22),templates);
        negative.push({font,script,raw,result,category:result?.accepted?'wrong':'rejected'});
      }
      return {cases,validation,stress,negative};
    },{fonts,heldOut,unseen,mode});
    const {cases:primary,validation,stress,negative}=cases;
    assert.equal(primary.length,240);
    assert.equal(validation.length,72);
    assert.equal(stress.length,96);
    assert.equal(negative.length,24);
    for(const font of [...fonts,...heldOut]){
      const rows=primary.filter(x=>x.font===font),counts={correct:0,wrong:0,rejected:0};
      rows.forEach(x=>counts[x.category]++);
      console.log(JSON.stringify({font,heldOut:heldOut.includes(font),...counts}));
    }
    for(const [set,rows] of [['primary',primary],['additional',validation],['stress',stress],['negative',negative]]){
      const counts={correct:0,wrong:0,rejected:0};rows.forEach(x=>counts[x.category]++);
      console.log(JSON.stringify({mode,set,total:rows.length,...counts}));
      for(const sample of rows.filter(x=>x.category==='wrong')) console.log('FALSE_ACCEPT '+JSON.stringify(sample));
    }
    // Diagnostic only, not a release acceptance criterion. Do not train on
    // the held-out fonts or assume synthetic success transfers to gameplay.
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
