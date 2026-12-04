'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),site='https://aoz.test';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
 const errors=[],calls=[];let role='owner',state=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>localStorage.setItem('aozHubManualLang','ru'));
 await page.route('**/*',route=>{
  const rq=route.request(),u=new URL(rq.url());
  if(u.hostname==='telegram.org')return route.fulfill({contentType:'application/javascript',body:"window.Telegram={WebApp:{initData:'test-signed-data',initDataUnsafe:{user:{id:41,language_code:'ru'}},ready(){},expand(){},showConfirm(text,cb){cb(window.shouldConfirm===true)}}};"});
  if(u.origin===site){
   const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
   return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.fulfill({status:404,body:''});
  }
  if(u.pathname.endsWith('/aoz-notifications')){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','access-control-allow-methods':'POST, OPTIONS'};
   if(rq.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const d=rq.postDataJSON();calls.push(d);assert.equal(d.initData,'test-signed-data');
   let response={ok:true};
   if(d.action==='admin_access')response={ok:true,promo:true,owner:role==='owner'};
   if(d.action==='admin')response={ok:true,counts:{},history:[]};
   if(d.action==='news_preview'){
    assert.equal(d.category,'v1');assert.equal(d.sourceLanguage,'ru');
    response={ok:true,total:2,audienceToken:'demo-snapshot',counts:{ru:1,en:1},missingLanguages:d.translations.en?[]:['en']};
   }
   if(d.action==='news_translate'){
    assert.deepEqual([d.category,d.original,d.sourceLanguage,d.targetLanguage],['v1','Новая ссылка','ru','en']);
    response={ok:true,text:'Automatic draft'};
   }
   if(d.action==='news_queue'){
    assert.deepEqual([d.category,d.original,d.translations.en,d.audienceToken,d.confirm],['v1','Новая ссылка','New link','demo-snapshot',true]);
    state=[{id:'test-id',category:'v1',status:'queued',pending:2,sent:0,total:2}];
   }
   if(d.action==='news_history')response={ok:true,history:state};
   if(d.action==='news_batch'){
    assert.deepEqual([d.campaign,d.confirm],['test-id',true]);state=[{...state[0],status:'completed',sent:2,pending:0}];
   }
   return route.fulfill({json:response,headers});
  }
  return route.abort();
 });
 await page.goto(site);
 await page.locator('#acOpen').click({timeout:7000});
 await page.locator('#acNewsTab').click();
 assert.equal(await page.locator('#ntAdmin').isVisible(),false);
 await page.locator('#acNewsOriginal').fill('Новая ссылка');
 await page.locator('#acNewsPreviewButton').click();
 await page.getByText('Не хватает переводов: English',{exact:true}).waitFor();
 assert(await page.locator('#acNewsQueue').isDisabled());
 await page.locator('#acNewsTranslate').click();
 await page.waitForFunction(()=>document.querySelector('#acNewsTranslation').value==='Automatic draft');
 assert.deepEqual(calls.filter(c=>c.action==='news_translate').map(c=>c.targetLanguage),['en']);
 assert.equal(calls.filter(c=>c.action==='news_batch').length,0);
 await page.locator('#acNewsTranslationLanguage').selectOption('en',{force:true});
 await page.locator('#acNewsTranslation').fill('New link');
 assert(!(await page.locator('#acNewsPreview').isVisible()));
 await page.locator('#acNewsPreviewButton').click();
 await page.locator('#acNewsQueue').waitFor();
 await page.locator('#acNewsPreviewLanguage').selectOption('en',{force:true});
 assert.equal(await page.locator('.acNewsMessage').textContent(),'New link');
 await page.locator('#acNewsQueue').click();
 assert.equal(calls.filter(c=>c.action==='news_queue').length,0);
 await page.evaluate(()=>window.shouldConfirm=true);
 await page.locator('#acNewsQueue').click();
 const send=page.locator('#acNewsHistory button');await send.waitFor();
 assert.equal(calls.filter(c=>c.action==='news_batch').length,0);
 await send.click();await page.getByText('China V1 · Завершена',{exact:true}).waitFor();
 assert.equal(calls.filter(c=>c.action==='news_batch').length,1);
 await page.locator('#acPromoTab').click();
 assert(await page.locator('#ntAdmin').isVisible());
 role='promo';await page.reload();await page.locator('#acOpen').click();
 assert(!(await page.locator('#acNewsTab').isVisible()));
 assert.deepEqual(errors,[]);
 console.log('Owner news tab, version filter, editable automatic translations, no missing-language queue, separate explicit queue/send confirmations and promo-only exclusion passed; network fully mocked.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
