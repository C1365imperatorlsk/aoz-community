'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const {chromium}=require('playwright-core');
const base='http://aoz.test';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 const failures=[];
 const check=(actual,expected,where)=>{if(actual!==expected)failures.push({where,actual,expected});};
 try{
  for (const [locale,appKey,tag,splash] of [['zh-CN','en','en','Loading…'],['zh-TW','zh','zh-Hant','載入中…'],['zh-Hant-HK','zh','zh-Hant','載入中…']]){
   const p=await b.newPage({viewport:{width:390,height:780},locale,isMobile:true,hasTouch:true});
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());if(u.origin!==base)return r.abort();
    const file=path.join(__dirname,'..',u.pathname==='/'?'index.html':u.pathname);
    if(!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:'Not found'});
    return r.fulfill({path:file,contentType:/\.m?js$/.test(file)?'application/javascript':undefined});
   });
   await p.goto(base+'/index.html');
   await p.locator('#hubLanguageToggle').waitFor({timeout:5000});
   check(await p.locator('#aozSplashStatus').textContent(),splash,locale+' splash');
   check(await p.locator('#lang').inputValue(),appKey,locale+' Hub');
   for (const [screen,ready] of [['artifacts','.art-header'],['decorations','#scope']]) {
    await p.evaluate(screen=>hubShow(screen),screen);
    const frame=p.frameLocator('#hub-'+screen+' iframe');
    await frame.locator(ready).waitFor({timeout:5000});
    check(await frame.locator('html').getAttribute('lang'),tag,locale+' embedded '+screen);
   }
   const cases=[['privacy.html','#content h2'],['collections/artifacts.html','#art-panel nav, #art-panel .tools'],['decorations/index.html','#scope']];
   for(const [url,ready] of cases){
    await p.goto(base+'/'+url);
    if(url==='collections/artifacts.html')await p.locator('html').waitFor({state:'attached'});
    else await p.locator(ready).first().waitFor({state:'attached'});
    await p.waitForTimeout(80);
    check(await p.locator('html').getAttribute('lang'),tag,locale+' '+url+' inferred');
    for(const [param,explicit] of [['zh-Hant','zh-Hant'],['zh-CN','en'],['zh-hans','en'],['zh','zh-Hant']]){
     if(locale!=='zh-CN')break;
     await p.goto(base+'/'+url+'?lang='+param);
     await p.waitForTimeout(80);
     check(await p.locator('html').getAttribute('lang'),explicit,url+' ?lang='+param);
    }
   }
   await p.close();
  }
  assert.deepEqual(failures,[]);
  console.log('Splash and standalone locale routing passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
