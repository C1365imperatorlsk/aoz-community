'use strict';
// Compare optimized contrast crops to the full-contrast reference on synthetic
// patterns. No game images or player values are used by CI.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const source=fs.readFileSync(path.join(__dirname,'../data/city-import-ocr.js'),'utf8');
async function main(){
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    await page.setContent('<html></html>');
    const instrumented=source
      .replace("const vendor = new URL('../assets/city-import-ocr/', script.src).href;","const vendor = 'https://example.invalid/';")
      .replace('return Object.freeze({limits, scan, focusBands, mapBandLine, signedPercentRecovery});','return Object.freeze({prepare});');
    assert.notEqual(instrumented,source);
    await page.addScriptTag({content:instrumented});
    const result=await page.evaluate(()=>{
      let cases=0;
      for(const [w,h] of [[720,1600],[690,1536],[1080,1920],[640,480],[320,740]]){
        const image=document.createElement('canvas'); image.width=w;image.height=h;
        const ctx=image.getContext('2d');const pixels=ctx.createImageData(w,h);
        // Colored edges, alternating backgrounds, and irregular text-like marks.
        for(let y=0;y<h;y++)for(let x=0;x<w;x++){
          const i=(y*w+x)*4,v=(x*13+y*17+(y>>5)*71)%256;
          pixels.data[i]=v;pixels.data[i+1]=(v+((x+y)%41)*5)%256;pixels.data[i+2]=(v*3)%256;pixels.data[i+3]=255;
        }
        ctx.putImageData(pixels,0,0);
        const full=CityImportOCR.prepare(image,true);
        for(const [focus,zoomed] of [[[.91,.98],true],[[.13,.16],false],[[.5],false],[[.01],false],[[.99],true],[[.1,.9],false]]){
          const actual=CityImportOCR.prepare(image,true,focus,zoomed,false);
          const {width,height,pad}=full;
          let expected=full.canvas;
          if(Math.max(...focus)-Math.min(...focus)<.15){
            const top=Math.max(0,Math.floor((Math.min(...focus)-.045)*height));
            const bottom=Math.min(height,Math.ceil((Math.max(...focus)+.065)*height));
            const zoom=zoomed?1.7:1;
            expected=document.createElement('canvas');
            expected.width=Math.round(full.canvas.width*zoom);
            expected.height=Math.round((bottom-top+2*pad)*zoom);
            const out=expected.getContext('2d');out.fillStyle='#fff';out.fillRect(0,0,expected.width,expected.height);
            out.drawImage(full.canvas,0,pad+top,full.canvas.width,bottom-top,0,pad*zoom,full.canvas.width*zoom,(bottom-top)*zoom);
            if(actual.yOffset!==top*zoom||actual.pad!==pad*zoom||actual.width!==width*zoom||actual.height!==height*zoom)throw Error('Changed OCR coordinate mapping');
          }
          if(expected.width!==actual.canvas.width||expected.height!==actual.canvas.height)throw Error('Changed OCR canvas dimensions');
          const read=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          const a=read(expected),b=read(actual.canvas);
          if(a.some((v,i)=>v!==b[i]))throw Error('Contrast crop pixels differ '+w+'x'+h+' '+focus+' '+zoomed);
          cases++;
          if(expected!==full.canvas)expected.width=expected.height=0;
          actual.canvas.width=actual.canvas.height=0;
        }
        full.canvas.width=full.canvas.height=0;
      }
      return {cases};
    });
    assert.equal(result.cases,30);
    console.log('Pixel-identical contrast crops: '+result.cases+'/'+result.cases);
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
