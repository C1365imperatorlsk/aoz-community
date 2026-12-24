'use strict';
const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),site='https://aoz.test',cid='12345678-1234-4234-8234-123456789abc';
(async()=>{const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const enabled of [true,false]){
 const page=await b.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});const calls=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));await page.addInitScript(()=>localStorage.setItem('aozHubManualLang','ru'));
 const campaign={id:cid,category:'v3',promo_code:'FIXTURE',status:'queued',total:100,pending:100};
 await page.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.hostname==='telegram.org')return r.fulfill({contentType:'application/javascript',body:"window.Telegram={WebApp:{initData:'fixture-signed',initDataUnsafe:{user:{id:1}},ready(){},expand(){},showConfirm(s,cb){cb(true)}}};"});if(u.origin===site){const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404,body:''})}
 if(u.pathname.endsWith('/aoz-notifications')){const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','access-control-allow-methods':'POST, OPTIONS'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers});const d=q.postDataJSON();calls.push(d);let response={ok:true};
 if(d.action==='admin_access')response={ok:true,owner:true,promo:true};
 if(d.action==='admin')response={ok:true,counts:{total:100},history:[campaign],workerEnabled:enabled};
 if(d.action==='promo_background_start'){assert.equal(d.confirm,true);response={ok:true,background:true,history:[campaign]};}
 if(d.action==='batch'){assert.equal(d.confirm,true);response={ok:true,history:[{...campaign,status:'completed',sent:100,pending:0}]};}
 return r.fulfill({json:response,headers});}return r.abort()});
 await page.goto(site);await page.locator('#acOpen').click();await page.locator('#ntHistory .ntCampaign button').last().click();
 if(enabled){await page.getByText('Рассылка поставлена в фоновую очередь. Можно закрыть HUB.',{exact:true}).waitFor();assert.match(await page.locator('#ntBatchHint').textContent(),/можно закрыть/);assert.equal(calls.filter(x=>x.action==='promo_background_start').length,1);assert.equal(calls.filter(x=>x.action==='batch').length,0);}
 else{await page.locator('#acStatus').filter({hasText:'Отправка завершена.'}).waitFor();assert.equal(calls.filter(x=>x.action==='batch').length,1);assert.equal(calls.filter(x=>x.action==='promo_background_start').length,0);}
 assert.deepEqual(errors,[]);await page.close();
 }
 console.log('Background and legacy paths: one confirmed start, no client batch loop in background mode; page can close. Mocked API.');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
