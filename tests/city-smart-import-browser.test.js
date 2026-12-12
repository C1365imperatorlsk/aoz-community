'use strict';
// Public City UI: intercepted OCR responses, no actual user images or network.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..'), origin='https://aoz.test';
const engine=process.env.AOZ_TEST_ENGINE||'chromium';
assert(['chromium','webkit'].includes(engine));
const opts=engine==='chromium'&&process.env.AOZ_CHROMIUM?{executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']}:{};
const image=name=>({name,mimeType:'image/png',buffer:Buffer.from(name)});
const stub=`const CityImportOCR={async scan(files){
 const d=CityImportDetails;const stat=d.stats.find(x=>x.id==='march.speed');
 const obs=files.map(f=>CitySmartImport.observation([
  {label:d.title.en,value:'',header:true},
  {label:stat.labels.en,value:f.name.startsWith('left')?'-51.1%':'-52.8%',confidence:98}
 ],'en'));
 return {observations:obs,rejected:[],rows:CitySmartImport.combine(obs)};
}};`;
const stockStub=`const readStock=async()=>({readings:{food:StockOCR.balance('2000'),fuel:StockOCR.balance('25')},rejected:[],conflicts:[]});`;
(async()=>{
 const browser=await ({chromium,webkit})[engine].launch(opts);let languages;
 try{
  for(let i=0;i<(languages?.length||1);i++){
   const l=languages?.[i]||'ru', width=[320,390,600][i%3], errors=[], requested=[];
   const c=await browser.newContext({viewport:{width,height:800}});
   try{
    await c.addInitScript(lang=>localStorage.setItem('aozHubManualLang',lang),l);
    await c.route('**/*',async route=>{
     const u=new URL(route.request().url());
     if(u.origin!==origin)return route.abort();
     if(u.pathname==='/data/city-import-ocr.js'){
      requested.push('details');return route.fulfill({body:stub,contentType:'text/javascript'});
     }
     if(u.pathname==='/data/city-stock-ocr.js'){
      requested.push('stock');return route.fulfill({body:stockStub,contentType:'text/javascript'});
     }
     if(u.pathname==='/data/city-video-import.js')requested.push('video');
     const f=path.resolve(root,decodeURIComponent(u.pathname.slice(1))||'index.html');
     if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});
     return route.fulfill({status:404,body:''});
    });
    const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9000);
    await p.goto(origin);await p.evaluate(()=>{window.aozFinishSplash?.();hubShow('city');});
    if(!languages){const all=await p.evaluate(()=>HubLocales.supported);languages=['ru',...all.filter(x=>x!=='ru')];}
    assert.equal(await p.locator('#lang').inputValue(),l);
    assert.equal(await p.locator('[data-city-video]').count(),0);
    assert.deepEqual(requested,[]);
    const files=p.locator('[data-city-screenshot]');
    await files.setInputFiles([image('left.png'),image('right.png')]);
    const conflict=p.locator('[data-city-ocr-stat="march.speed"]');
    await conflict.waitFor();
    if(l==='ka'){
      assert.equal(await conflict.locator('legend').textContent(),'მარშის სიჩქარე');
      assert.match(await p.locator('.cpSmartGroup > summary').first().textContent(),/^სამხედრო საქმე/u);
      assert.match(await p.locator('.cpSmartOutput > .cpHint').first().textContent(),/^დეტალები · ინგლისური/u);
      const labels = await p.locator('.cpStockLanguage option').allTextContents();
      assert.equal(labels.length,20);
      assert(labels.every(label=>/[ა-ჰ]/u.test(label)));
    }
    const choice=conflict.locator('[data-city-ocr-include]');
    const field=conflict.locator('[data-city-ocr-value]');
    assert.equal(await choice.isChecked(),false);assert.equal(await field.getAttribute('dir'),'ltr');
    const save=p.locator('[data-city-ocr-apply]');assert.equal(await save.isDisabled(),true);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await field.fill('-52.8%');await save.click();
    await p.locator('[data-city-ocr-updated]').waitFor();
    const row=await p.evaluate(()=>JSON.parse(localStorage.getItem('aozMyCity_v1')).profiles.global.systems.details.stats['march.speed'].value);
    assert.equal(row,'-52.8');
    await p.locator('[data-city-inventory-file]').setInputFiles(image('stock.png'));
    await p.locator('[data-city-inventory-apply]').click();
    assert.equal(await p.locator('[data-city-inventory-balance="fuel"]').getAttribute('data-value'),'25');
    await p.reload();await p.evaluate(()=>{window.aozFinishSplash?.();hubShow('city');});
    await p.locator('[data-city-ocr-updated]').waitFor();
    assert.equal(await p.locator('[data-city-inventory-balance="fuel"]').getAttribute('data-value'),'25');
    assert.deepEqual(errors,[]);assert.deepEqual(requested,['details','stock']);
   }finally{await c.close();}
  }
  console.log(JSON.stringify({engine,languages:languages.length,screenshotOnly:true,lazyOcr:true,conflictAndInventory:true,network:'mocked'}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
