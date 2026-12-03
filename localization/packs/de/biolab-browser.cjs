'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'../../..');
const source=fs.readFileSync(path.join(root,'biolab-preview.html'),'utf8');
const file='biolab-preview.html';
const packs=Object.fromEntries(['de','nl','fr'].map(l=>[l,JSON.parse(fs.readFileSync(path.resolve(__dirname,'..',l,'messages.json')))[file]]));
const html=source.replace(/(<script[^>]*id="data"[^>]*>)([\s\S]*?)(<\/script>)/,(_,start,text,end)=>{
  const data=JSON.parse(text);
  for(const [lang,pack] of Object.entries(packs)){
    data.ui[lang]={};
    for(const [key,value] of Object.entries(pack)){
      if(key.startsWith('D.ui.'))data.ui[lang][key.slice(5)]=value;
      const pos=key.match(/^D\.quiz\[(\d+)\]\.loc\[(\d+)\]$/);
      if(pos)(data.quiz[pos[1]].loc[lang]??=[])[pos[2]]=value;
    }
  }
  return start+JSON.stringify(data)+end;
}).replace('<select id="lang" aria-label="Language">',x=>x+Object.keys(packs).map(l=>'<option value="'+l+'">'+l+'</option>').join(''));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:800}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!=='http://aoz.test')return route.abort();
      if(url.pathname==='/'+file)return route.fulfill({contentType:'text/html',body:html});
      const asset=path.resolve(root,'.'+url.pathname);
      return asset.startsWith(root+path.sep)&&fs.existsSync(asset)?route.fulfill({path:asset}):route.abort();
    });
    await page.goto('http://aoz.test/'+file+'?lang=de');
    for(const [lang,pack] of Object.entries(packs)){
      await page.locator('#lang').selectOption(lang);
      assert.equal(await page.locator('#title').textContent(),pack['D.ui.title']);
      for(const key of ['potential','skill','trust','health','genes','zombies','collect','quiz','plan']){
        assert(await page.evaluate(tab=>window.aozSearchOpen(null,tab,null),key));
        assert.equal(await page.locator('html').getAttribute('lang'),lang);
      }
    }
    await page.goto('http://aoz.test/index.html');
    for(const lang of Object.keys(packs)){
      const pack=JSON.parse(fs.readFileSync(path.resolve(__dirname,'..',lang,'messages.json')))['index.html'];
      const shell=Object.fromEntries(Object.entries(pack).filter(([key])=>key.startsWith('hubCopy.')).map(([key,value])=>[key.slice(8),value]));
      const result=await page.evaluate(({lang,shell})=>{
        const sourceKeys=Object.keys(hubCopy.en).sort();
        hubCopy[lang]=shell;
        const picker=document.getElementById('lang');
        if(picker.tagName==='SELECT')picker.add(new Option(lang,lang));
        picker.value=lang;
        hubTiles('allCalcTiles',hubCalcs);
        return {sourceKeys,expected:hubCalcs.map(k=>shell[k]),shown:Array.from(document.querySelectorAll('#allCalcTiles strong'),el=>el.textContent)};
      },{lang,shell});
      assert.deepEqual(Object.keys(shell).sort(),result.sourceKeys);
      assert.deepEqual(result.shown,result.expected);
    }
    assert.deepEqual(errors,[]);
    console.log('Chromium: three locale switches and nine lab tabs, shell key parity and root calculator tiles per locale passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
