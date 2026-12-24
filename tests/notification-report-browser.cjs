'use strict';
const {chromium}=require('playwright-core');const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),site='https://aoz.test',id='12345678-1234-4234-8234-123456789abc';
(async()=>{const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const locale of ['ru','en','ar']){
 const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
 let owner=true;const errors=[],calls=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(l=>localStorage.setItem('aozHubManualLang',l),locale);
 await page.route('**/*',route=>{const q=route.request(),u=new URL(q.url());
 if(u.hostname==='telegram.org')return route.fulfill({contentType:'application/javascript',body:"window.Telegram={WebApp:{initData:'fixture-signed',initDataUnsafe:{user:{id:41}},ready(){},expand(){}}};"});
 if(u.origin===site){const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?route.fulfill({path:f}):route.fulfill({status:404,body:''});}
 if(u.pathname.endsWith('/aoz-notifications')){
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','access-control-allow-methods':'POST, OPTIONS'};if(q.method()==='OPTIONS')return route.fulfill({status:204,headers});
 const d=q.postDataJSON();calls.push(d);let response={ok:true};
 if(d.action==='admin_access')response={ok:true,owner,promo:true};
 if(d.action==='admin')response={ok:true,counts:{total:20,v3:20},history:[{id,category:'v3',promo_code:'FIXTURE',status:'completed',total:20,sent:19,failed:1}]};
 if(d.action==='promo_report'){assert.equal(d.id,id);response={ok:true,total:20,counts:{sent:19,failed:1},rows:[{id:'999999',status:'failed',error_code:403,inferred:true,at:'2026-12-24T15:52:37Z'}],next:null};}
 if(d.action==='promo_profile'){assert.equal(d.id,id);assert.equal(d.target,'999999');assert.equal(d.confirm,true)}
 return route.fulfill({json:response,headers});}return route.abort();});
 await page.goto(site);await page.locator('#acOpen').click({timeout:10000});await page.locator('#ntHistory .ntCampaign button').waitFor();assert.equal(calls.filter(x=>x.action==='promo_report').length,0);
 await page.locator('#ntHistory .ntCampaign button').first().click();await page.locator('.ntReportPanel article').waitFor();assert.match(await page.locator('.ntReportPanel').textContent(),/403/);
 assert.equal(calls.filter(x=>x.action==='promo_profile').length,0);await page.locator('.ntReportPanel article button').click();await page.waitForFunction(()=>document.querySelector('.ntReportPanel article p:last-child').textContent.length>15);
 assert.equal(calls.filter(x=>x.action==='promo_profile').length,1);assert.equal(calls.filter(x=>x.action==='batch').length,0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 owner=false;await page.reload();await page.locator('#acOpen').click();await page.locator('#ntHistory .ntCampaign').waitFor();assert.equal(await page.locator('#ntHistory .ntCampaign button').count(),0);assert.deepEqual(errors,[]);await page.close();
 }
 console.log('Owner report opens, private profile button requested by click, delegate hidden, RU/EN/AR mobile, no campaign send. All API responses mocked.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
