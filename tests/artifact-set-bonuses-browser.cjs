'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin='https://aoz.test',root=path.resolve(__dirname,'..');
const packs=new Set(['de','nl','fr','ja','ko','th','tr','pl','ms','id']);
const languages=['ru','en','es','vi','ar','zh','zh-hans','hr','it','pt',...packs];
(async()=>{
 const {setBonusSeries}=await import('../collections/artifact-set-bonuses.mjs');
 const data=require('../collections/artifact-progression.json');
 assert.deepEqual(setBonusSeries(data.sets[101711875]),{tiers:[4,6,8,10,12,13,14,15],stats:[
  {id:50397384,values:[8,16,24,32,40,48,56,64]},
  {id:50397427,values:[26,52,78,104,130,156,182,208]},
  {id:50397428,values:[26,52,78,104,130,156,182,208]}
 ]});
 assert.deepEqual(setBonusSeries([[4,[[1,0]]],[6,[[2,9]]]]).stats,[{id:1,values:[0,null]},{id:2,values:[null,9]}]);
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:390,height:840},isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   const f=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
   if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({path:f});
 });
 for(const [idx,lang] of languages.entries()){
  await p.setViewportSize({width:[320,390,600][idx%3],height:850});
  await p.goto(origin+'/collections/artifacts'+(packs.has(lang)?'.'+lang:'')+'.html?lang='+encodeURIComponent(lang));
  await p.locator('button[data-mode="sets"]').click();
  const set=p.locator('.artset').filter({hasText:lang==='ru'?'Сильная воля':/./}).nth(lang==='ru'?0:1);
  await set.locator(':scope > summary').click();
  const perk=set.locator('[data-effect="50397384"]');
  assert(await perk.isVisible(),lang+' perk visible before any extra tap');
  assert.equal(await perk.locator('.art-set-tier').count(),8,lang);
  assert.equal(await set.locator('details').count(),0,lang);
  assert.equal(await set.locator('.artifact-card').count(),4,lang);
  assert.equal(await set.locator('.art-set-bonuses').evaluate(e=>e.nextElementSibling?.className),'artifact-grid',lang);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' no horizontal overflow');
  if(lang==='ru'){
   assert.match(await perk.locator('h4').innerText(),/Снижение урона по войскам ближнего боя/);
   assert.equal(await perk.locator('[data-stars="4"] dd').innerText(),'+0,8%');
   assert.equal(await perk.locator('[data-stars="15"] dd').innerText(),'+6,4%');
   const second=set.locator('[data-effect="50397427"]');
   assert.equal(await second.locator('[data-stars="4"] dd').innerText(),'+2,6%');
   assert.equal(await second.locator('[data-stars="15"] dd').innerText(),'+20,8%');
   if(process.env.AOZ_SET_SCREENSHOT){
    await p.setViewportSize({width:410,height:920});
    await set.locator(':scope > summary').evaluate(e=>e.scrollIntoView({block:'start'}));
    await p.screenshot({path:process.env.AOZ_SET_SCREENSHOT,animations:'disabled'});
   }
   await set.locator('.artifact-card').first().click();
   assert(await p.locator('.art-picker-trigger').isVisible(),'individual calculator remains navigable');
  }
 }
 assert.deepEqual(errors,[]);
 console.log('Set milestone visibility, Russian values, item navigation and no overflow on all 20 locales');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
