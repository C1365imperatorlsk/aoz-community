'use strict';
// Offline test: all requests are served from the local review checkout.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const data=require('../data/combat-stat-index.js');
const root=path.resolve(__dirname,'..'),origin='https://aoz.test';
const ids=[50462864,50462865,50462867,50462868,50397350];
const langs=['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:840},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
   const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({path:file});
  });
  await page.addInitScript(()=>{localStorage.setItem('aozHub.whatsNew.1.3.888','1');if(!localStorage.getItem('aozHubManualLang'))localStorage.setItem('aozHubManualLang','ru')});
  await page.goto(origin);
  const input=page.locator('.at-searchline input'), rows=page.locator('.at-result-item'),title=page.locator('.at-stat-summary strong');
  let checks=0;
  for(const lang of langs){
   await page.evaluate(l=>localStorage.setItem('aozHubManualLang',l),lang);await page.reload();await page.evaluate(()=>window.aozFinishSplash?.());
   assert.equal(await page.locator('#lang').inputValue(),lang);
   for(const id of ids){
    const label=data.stats[id].labels[lang][0];await input.fill(label+(id===50397350?' 5%':' 420000'));
    await page.waitForFunction(({label,count})=>document.querySelector('.at-stat-summary strong')?.textContent.trim()===label&&document.querySelectorAll('.at-result-item').length===count,{label,count:id===50397350?1:5});
    assert.equal(await title.textContent(),label);assert.equal(await rows.count(),id===50397350?1:5);
    assert.doesNotMatch((await rows.allTextContents()).join(' '),/undefined/);checks++;
   }
  }
  await page.evaluate(()=>localStorage.setItem('aozHubManualLang','ru'));await page.reload();await page.evaluate(()=>window.aozFinishSplash?.());
  await input.fill('Доля раненых биозомби 5%');await rows.filter({hasText:'Люси · Лечение'}).waitFor();
  assert.match(await rows.first().textContent(),/5\s*%.*11\s*%/);await rows.first().tap();
  const bio=page.frameLocator('#hubBiolab iframe');await bio.locator('[data-tab="health"][aria-pressed="true"]').waitFor();
  assert.equal(await bio.locator('#hero').inputValue(),'201326762');
  for(const [stage,percent] of [[3,5],[5,8],[14,11]]){
   await bio.locator('#healStage').selectOption(String(stage));
   assert.match(await bio.locator('#panel').textContent(),new RegExp('Доля раненых биозомби\\s*'+percent+'\\s*%'));
  }
  await page.locator('#hubHistoryBack').tap();assert.equal(await input.inputValue(),'Доля раненых биозомби 5%');
  console.log(`${checks}/100 browser searches and Lucy treatment navigation passed`);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
