'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const base='http://aoz.test';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
   for(const width of [320,390,600]){
     const page=await browser.newPage({viewport:{width,height:720},isMobile:true,hasTouch:true,locale:'zh-CN'});
     await page.route('**/*',route=>{
       const url=new URL(route.request().url());
       if(url.origin!==base)return route.abort();
       const name=path.join(__dirname,'..',url.pathname==='/'?'index.html':url.pathname);
       if(!fs.existsSync(name)||!fs.statSync(name).isFile())return route.fulfill({status:404,body:'Not found'});
       return route.fulfill({path:name,contentType:/\.m?js$/.test(name)?'application/javascript':undefined});
     });
     await page.goto(base);
     const toggle=page.locator('#hubLanguageToggle');
     assert.equal(await toggle.locator('.hlpCurrent').textContent(),'English');
     await toggle.tap();
     const choices=page.getByRole('option');
     assert.equal(await choices.count(),9);
     assert.equal(await page.locator('.hlpOption .hlpFlag[aria-hidden=true]').count(),9);
     assert.equal(await choices.filter({hasText:'简体中文'}).count(),0);
     const dialog=page.getByRole('dialog');
     const fit=await dialog.evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.right<=document.documentElement.clientWidth+1});
     assert(fit);
     await page.locator('.hlpOption[data-language=zh]').tap();
     assert.equal(await toggle.locator('.hlpCurrent').textContent(),'繁體中文');
     assert.equal(await page.evaluate(()=>localStorage.getItem('aozHubManualLang')),'zh');
     await page.reload();
     assert.equal(await toggle.locator('.hlpCurrent').textContent(),'繁體中文');
     await toggle.tap();
     await page.locator('.hlpOption[data-language=ar]').tap();
     await toggle.tap();
     assert.equal(await dialog.getAttribute('dir'),'rtl');
     assert.equal(await page.locator('[data-language=ar]').getAttribute('aria-selected'),'true');
     await page.close();
   }
   console.log('Root language menu passed at 320, 390 and 600 px');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
