// Serve local files at the public URL using Playwright routing. No request reaches the network.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const home='https://c1365imperatorlsk.github.io/aoz-community/';
const ids='en ru es vi ar zh hr it pt de nl fr zh-hans ja ko th tr pl ms id'.split(' ');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const seen=[],errors=[],unknown=[];let pilot=false;
 await context.route('**/*',async route=>{
  const r=route.request(),url=r.url();
  if(url==='https://telegram.org/js/telegram-web-app.js?65')return route.fulfill({contentType:'application/javascript',body:"window.Telegram={WebApp:{platform:'android',initData:'"+(pilot?"start_param=citypilot&user=%7B%22id%22%3A101%7D&hash=0000000000000000000000000000000000000000000000000000000000000000":"offline-fixture")+"',initDataUnsafe:{user:{id:101,language_code:'fr'}},ready(){},expand(){},requestWriteAccess(cb){cb(true)}}}"});
  if(url.startsWith(home)&&r.method()==='GET'){
   const file=path.resolve(root,decodeURIComponent(new URL(url).pathname.slice('/aoz-community/'.length))||'index.html');
   if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:404,body:''});
  }
  if(url.startsWith('https://uumrupvxvlwwofsydgqd.supabase.co/functions/v1/')){
   const name=url.split('/').pop();
   const data=name==='aoz-feedback'?r.postData():r.postDataJSON();
   seen.push({name,data});
   const reply=name==='aoz-board'?{ok:true,api:9,allowed:pilot,rules_version:1,rules_accepted:false,role:'user',categories:[]}:name==='aoz-city-sync-owner-pilot'?{ok:false,error:'forbidden'}:name==='aoz-feedback'?{ok:true,ticket:'fixture',owner_delivery:'sent'}:{ok:true,owner:false,promo:false,preferences:data?.preferences||null};
   return route.fulfill({headers:{'access-control-allow-origin':'*'},json:reply});
  }
  unknown.push(url);return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(home);assert.equal(await page.locator('#lang').inputValue(),'fr');
 let reference;
 for(const id of ids){
  seen.length=0;
  await page.locator('#hubLanguageToggle').click();
  await Promise.all([page.waitForNavigation(),page.locator('.hlpOption[data-language="'+id+'"]').click()]);
  await page.evaluate(()=>window.aozFinishSplash?.());
  assert.equal(await page.locator('#lang').inputValue(),id);
  assert.equal(await page.evaluate(()=>localStorage.getItem('aozHubManualLang')),id);
  assert.deepEqual((await page.evaluate(()=>HubLocales.supported)).sort(),[...ids,'ka'].sort());
  assert(await page.locator('#board09Open').evaluate(el=>el.hidden));
  const service=ids.indexOf(id)<9?id:'en';
  assert(seen.some(x=>x.name==='aoz-board'&&x.data.lang===service));
  assert(seen.some(x=>x.name==='aoz-usage'&&x.data.app_open===1));
  assert.deepEqual(seen.filter(x=>x.name==='aoz-usage').flatMap(x=>Object.keys(x.data).filter(k=>k.startsWith('lang_'))),ids.indexOf(id)<9?['lang_'+id]:[]);
  await page.evaluate(()=>hubShow('build'));
  await page.locator('#building').selectOption('wall',{force:true});
  await page.locator('#from').selectOption('1',{force:true});await page.locator('#to').selectOption('3',{force:true});
  await page.locator('#calc').evaluate(el=>el.click());
  const totals=(await page.locator('#result .line strong').allTextContents()).map(x=>x.replace(/\D/g,'')).filter(Boolean);
  assert(totals.length>=2);if(reference)assert.deepEqual(totals,reference);else reference=totals;
  await page.evaluate(()=>hubShow('city'));
  const stock=page.locator('#hubCity [data-city-stock="1"]');
  if(id==='en')await stock.fill('250');
  assert.equal(await stock.inputValue(),'250');
  await page.evaluate(()=>document.getElementById('fbOpen').click());
  await page.locator('#fbDescription').fill('Offline fixture');
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/aoz-feedback')),page.locator('#fbSend').click()]);
  assert(seen.find(x=>x.name==='aoz-feedback').data.includes('name="language"\r\n\r\n'+(id==='zh-hans'?'en':id)+'\r\n'));
  await page.evaluate(async()=>{await ntLoad();await ntSave(true)});
  assert(seen.some(x=>x.name==='aoz-notifications'&&x.data.action==='save'&&x.data.preferences.language===service));
 }
 for(const [name,selector,expected] of [['privacy.html','#language','id'],['technology-preview.html','#language','id'],['island-preview.html','#locale','id']]){
  await page.goto(home+name);assert.equal(await page.locator(selector).inputValue(),expected);
 }
 await page.goto(home);
 await page.locator('.at-navbtn').nth(1).click();
 await page.locator('.at-open:visible').filter({hasText:'Artefak'}).first().click();
 const frame=page.frameLocator('#hub-artifacts iframe');
 await frame.locator('[data-mode="sets"]').click();assert(await frame.locator('.artset').count());
 assert(!seen.some(x=>x.name==='aoz-city-sync-owner-pilot'));
 pilot=true;seen.length=0;
 await page.reload();
 await page.locator('#board09Open').waitFor({state:'visible'});
 await page.locator('#board09Open').evaluate(el=>el.click());
 await page.locator('.b9-rules-gate').waitFor({state:'attached'});
 await page.evaluate(()=>hubShow('city'));
 await page.waitForFunction(()=>document.getElementById('hubCity')?.childElementCount>0);
 await page.waitForTimeout(150);
 assert(seen.some(x=>x.name==='aoz-city-sync-owner-pilot'&&x.data.action==='identify'));
 assert(!seen.some(x=>x.name==='aoz-city-sync-owner-pilot'&&x.data.action!=='identify'));
 for(const mode of ['dnt','gpc','saved']){
  const blocked=await context.newPage();seen.length=0;
  await blocked.addInitScript(mode=>{
   if(mode==='dnt')Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   if(mode==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
   if(mode==='saved')localStorage.setItem('aozHubAnalyticsConsent_v2','no');
  },mode);
  await blocked.goto(home);await blocked.evaluate(()=>{analyticsStart();analyticsTick();analyticsFlush()});
  assert(!seen.some(x=>['aoz-usage','aoz-audience'].includes(x.name)),mode);
  await blocked.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
 console.log('20 locales: native picker, Telegram preference, Android viewport, wall costs, stored city profile, statistics, denied board, feedback and subscription requests. No remote transport.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
