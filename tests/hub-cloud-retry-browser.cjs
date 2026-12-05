const {chromium}=require('playwright');const {randomUUID}=require('node:crypto');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), home='https://c1365imperatorlsk.github.io/aoz-community/';
const profileKey='aozHubCloud_v1:7001:setting:aozMyCity_v1';
const contextOptions={viewport:{width:390,height:840},isMobile:true,serviceWorkers:'block'};
const watchSyncBanner=page=>page.addInitScript(()=>{
 document.addEventListener('DOMContentLoaded',()=>{
  const node=document.getElementById('status');
  if(!node)return;
  window.fixtureBanners=[];
  new MutationObserver(()=>{if(!node.hidden)window.fixtureBanners.push(node.textContent);})
    .observe(node,{attributes:true,childList:true,subtree:true});
 },{once:true});
});
const waitForSynced=(page,stock)=>page.waitForFunction(([stock,index])=>{
 const base=JSON.parse(localStorage.getItem('aozHubCloud_v1:7001:base')||'null');
 const raw=base?.data?.aozMyCity_v1;
 return raw&&JSON.parse(raw).profiles.global.stock[index]===stock;
},Array.isArray(stock)?stock:[stock,0]);
(async()=>{const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
try{
let reads=0, writes=0, readUnavailable=false, failMode='never', identifyDown=false, remote=null, advanceRemote=false, remoteStock='999';
const routeHub=async route=>{
 const r=route.request(),u=new URL(r.url());
 if(u.hostname==='telegram.org')return route.fulfill({contentType:'application/javascript',body:"window.Telegram={WebApp:{platform:'android',initData:'hash=01&user=%7B%22id%22%3A7001%7D',initDataUnsafe:{user:{id:7001,language_code:'ru'}},ready(){},expand(){}}}"});
 if(u.href.startsWith(home)){const f=path.resolve(root,decodeURIComponent(u.pathname.slice('/aoz-community/'.length))||'index.html');if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});return route.fulfill({status:404,body:''});}
 if(u.pathname.endsWith('/aoz-hub-sync-beta')&&r.method()==='POST'){
  const x=r.postDataJSON();const headers={'access-control-allow-origin':'*'};
  if(x.action==='identify'&&identifyDown)return route.fulfill({headers,json:{ok:false,error:'unavailable'}});
  if(x.action==='read'){
   reads++;
   if(readUnavailable)return route.fulfill({status:503,headers,json:{ok:false,error:'unavailable'}});
  }
  if(x.action==='write'){
   writes++;
   if(failMode==='always'||(failMode==='one'&&writes===1))return route.abort('failed');
   remote={revision:randomUUID(),updatedAt:new Date().toISOString(),data:x.data};
  }
  if(x.action==='read'&&advanceRemote&&remote){
   const city=JSON.parse(remote.data.aozMyCity_v1);city.profiles.global.stock[0]=remoteStock;
   remote={...remote,revision:'5e24f128-a4fd-41a1-9bc1-59af045cd841',data:{...remote.data,aozMyCity_v1:JSON.stringify(city)}};
   advanceRemote=false;
  }
  return route.fulfill({headers,json:{ok:true,accountId:'7001',profile:remote}});

 }
 return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{ok:false}});
};
const waitForRead=(page,expected,timeout)=>page.waitForResponse(response=>
 response.url().endsWith('/aoz-hub-sync-beta')&&response.request().method()==='POST'&&
 response.request().postDataJSON().action==='read'&&reads===expected,{timeout});

for(const recovers of [true,false]){
 const context=await b.newContext(contextOptions);
 try{
  reads=0;writes=0;remote=null;readUnavailable=true;
  await context.route('**/*',routeHub);
  const page=await context.newPage();
  await watchSyncBanner(page);
  await Promise.all([waitForRead(page,4,15000),page.goto(home)]);
  await page.waitForFunction(()=>document.getElementById('syncRetry')?.disabled===false);
  assert.equal(reads,4,'Initial read used every automatic retry');
  assert.equal(writes,0);
  const launchTime=await page.evaluate(()=>performance.timeOrigin);
  assert.equal(await page.locator('#status').isVisible(),false);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),profileKey),null);
  assert.deepEqual(await page.evaluate(()=>fixtureBanners),[],'Read failures before any edit stay quiet');

  const frame=page.frameLocator('iframe[title="AOZ Community Hub"]');
  await frame.locator('#hubCity').evaluate(()=>hubShow('city'));
  const stock=frame.locator('#hubCity [data-city-stock="0"]');
  await Promise.all([waitForRead(page,5,5000),stock.fill('6543')]);
  assert.equal(await frame.locator('#hubCity .cpStatus').textContent(),'Изменения сохранены');
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).profiles.global.stock[0],profileKey),'6543');
  assert.equal(await page.locator('#status').isVisible(),false);
  assert.deepEqual(await page.evaluate(()=>fixtureBanners),[],'The first attempt after a saved edit stays quiet');

  if(recovers){
   readUnavailable=false;
   await waitForSynced(page,'6543');
   assert.deepEqual(await page.evaluate(()=>fixtureBanners),[],'Recovered sync stays quiet');
  }else{
   await page.waitForFunction(()=>!document.getElementById('status').hidden&&
    document.getElementById('syncStatusText').textContent==='Сохранено на устройстве. Не удалось синхронизировать.',
   {},{timeout:13000});
   assert.equal(reads,8,'The saved edit received its own full retry window');
   assert.equal(writes,0);
   assert.equal(await stock.inputValue(),'6543');
   const retry=page.locator('#syncRetry');
   assert.equal(await retry.isVisible(),true);
   readUnavailable=false;
   await retry.click();
   await waitForSynced(page,'6543');
   await page.locator('#status').waitFor({state:'hidden'});
  }
  assert.equal(await page.evaluate(()=>performance.timeOrigin),launchTime,'Recovery keeps the same shell document');
  assert.equal(writes,1);
  assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'6543');
 }finally{
  await context.close();
 }
}
console.log('Initial read retries: quiet until a durable edit, quiet recovery, or a manual retry after renewed exhaustion');

reads=0;writes=0;remote=null;readUnavailable=false;failMode='one';
const c=await b.newContext(contextOptions);
await c.route('**/*',routeHub);
const p=await c.newPage();await watchSyncBanner(p);await p.goto(home);
const f=p.frameLocator('iframe[title="AOZ Community Hub"]');
const m=f.locator('#hubCity [data-city-stock="0"]');
const status=p.locator('#status');
const synced=stock=>waitForSynced(p,stock);
await status.waitFor({state:'hidden'});
await f.locator('#hubHome').evaluate(()=>hubShow('titan'));
assert.equal(await f.locator('#hubTitan').isVisible(),true);
await f.locator('#hubCity').evaluate(()=>{hubShow('city');window.aozFinishSplash?.();});
await m.fill('20000');await synced('20000');
assert.deepEqual(await p.evaluate(()=>fixtureBanners),[],'Navigation and successful automatic retry stay quiet');
assert.equal(writes,2);
assert.equal(await m.inputValue(),'20000');
failMode='always';
await m.fill('30000');await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent==='Сохранено на устройстве. Не удалось синхронизировать.',{},{timeout:14000});
assert.equal(writes,6);assert.equal(await m.inputValue(),'30000');
failMode='never';await p.locator('#syncRetry').click();
await synced('30000');await status.waitFor({state:'hidden'});
assert.equal(writes,7);assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'30000');

advanceRemote=true;
await m.fill('40000');
await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent.startsWith('Настройки менялись'));
assert.equal(writes,7);assert.equal(await m.inputValue(),'40000');
assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'999');
const copies=p.locator('#syncReview');
const pick=copies.locator('select[data-sync-group="city"]');
const submit=copies.locator('button[type="submit"]');
await pick.waitFor();
assert.equal(await submit.isDisabled(),true);
await pick.selectOption('cloud');
const reloaded=p.waitForEvent('framenavigated',frame=>frame.parentFrame()!==null&&frame.url().includes('/index.html'));
await submit.click();
await reloaded;
await f.locator('#hubCity').evaluate(()=>{hubShow('city');window.aozFinishSplash?.();});
assert.equal(await m.inputValue(),'999');assert.equal(writes,7);
assert.equal(await copies.isVisible(),false);
assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('aozHubCloud_v1:7001:review-recovery'))[0].cloudRevision),'5e24f128-a4fd-41a1-9bc1-59af045cd841');
identifyDown=true;
const q=await c.newPage();
await q.goto(home);await q.waitForURL(url=>url.searchParams.has('aozLocal'));
await q.waitForFunction(()=>typeof HubPreferenceStorage!=='undefined');
assert.equal(await q.evaluate(()=>HubPreferenceStorage.getItem('aozMyCity_v1')),null);
await q.evaluate(()=>HubPreferenceStorage.setItem('aozMyCity_v1','guest draft'));
assert.equal(await q.evaluate(()=>localStorage.getItem('aozMyCity_v1')),null);
await q.reload();await q.waitForFunction(()=>typeof HubPreferenceStorage!=='undefined');
assert.equal(await q.evaluate(()=>HubPreferenceStorage.getItem('aozMyCity_v1')),null);
assert.equal(writes,7);
await q.close();
const restored=JSON.parse(remote.data.aozMyCity_v1);
restored.profiles.global.stock[0]='7654';
const file={name:'fixture-city.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(restored))};
const choose=async()=>{
 const [picker]=await Promise.all([p.waitForEvent('filechooser'),f.locator('[data-city-json-restore]').click()]);
 await picker.setFiles(file);
 await f.locator('[data-city-json-confirm]').waitFor();
};
await choose();
assert.match(await f.locator('.cpImport').innerText(),/Telegram:\s*#7001/);
assert.equal(await m.inputValue(),'999');assert.equal(writes,7);
await f.locator('[data-city-json-cancel]').click();
assert.equal(await m.inputValue(),'999');assert.equal(writes,7);
await choose();await f.locator('[data-city-json-confirm]').click();
await synced('7654');await status.waitFor({state:'hidden'});
assert.equal(await m.inputValue(),'7654');assert.equal(writes,8);
assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'7654');
console.log('Cloud save: bounded retry, safe cloud selection, backup of both versions, ephemeral guest mode, explicit verified City JSON recovery');
const inventory=()=>JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock;
const setNewDeviceSnapshot=async next=>p.evaluate(([key,stock])=>{
  const snap=JSON.parse(localStorage.getItem(key));
  snap.profiles.global.stock[0]=stock;
  localStorage.setItem(key,JSON.stringify(snap));
},[profileKey,next]);
const second=f.locator('#hubCity [data-city-stock="1"]');
await setNewDeviceSnapshot('999');
assert.equal(await m.inputValue(),'7654','Open form still displays the previous revision');
await second.fill('777');
await synced(['777',1]);await status.waitFor({state:'hidden'});
assert.deepEqual(inventory().slice(0,2),['999','777']);
assert.equal(await m.inputValue(),'999');
assert.equal(await second.evaluate(input=>input===document.activeElement),true);
await setNewDeviceSnapshot('888');
const writesBeforeConflict=writes;
await m.fill('1234');
assert.equal(await m.inputValue(),'888');
assert.equal(inventory()[0],'999');
assert.equal(writes,writesBeforeConflict);
const fieldBackups=await f.locator('#hubCity').evaluate(()=>CityProfile.backups(HubPreferenceStorage));
assert(fieldBackups.some(copy=>JSON.parse(copy.raw).profiles.global.stock[0]==='1234'),'The conflicting edit remains in the device backups');
console.log('Stale City form: disjoint edits merge and overlapping edits are preserved in a device backup');
const beforeOffline=writes;
await p.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,value:false}));
await m.fill('40001');
assert.equal(await status.isVisible(),false);
await p.waitForFunction(()=>!document.querySelector('#status').hidden &&
  document.querySelector('#syncStatusText').textContent==='Сохранено на устройстве. Не удалось синхронизировать.',
  {},{timeout:13000});
assert.equal(writes,beforeOffline);
assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).profiles.global.stock[0],profileKey),'40001');
await p.evaluate(()=>delete navigator.onLine);
await p.locator('#syncRetry').click();
await synced('40001');
await status.waitFor({state:'hidden'});
console.log('Offline: retained the local edit, warned only after the retry window, and synchronized on demand');



}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
