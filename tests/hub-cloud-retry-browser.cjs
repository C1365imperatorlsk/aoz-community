const {chromium}=require('playwright');const {randomUUID}=require('node:crypto');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), home='https://c1365imperatorlsk.github.io/aoz-community/';
(async()=>{const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
try{
let readGate;
let writes=0, failMode='one', identifyDown=false, identifyGate, remote=null, advanceRemote=false, remoteStock='999'; const c=await b.newContext({viewport:{width:390,height:840},isMobile:true,serviceWorkers:'block'});
await c.route('**/*',async route=>{
 const r=route.request(),u=new URL(r.url());
 if(u.hostname==='telegram.org')return route.fulfill({contentType:'application/javascript',body:"window.Telegram={WebApp:{platform:'android',initData:'hash=01&user=%7B%22id%22%3A7001%7D',initDataUnsafe:{user:{id:7001,language_code:'ru'}},ready(){},expand(){}}}"});
 if(u.href.startsWith(home)){const f=path.resolve(root,decodeURIComponent(u.pathname.slice('/aoz-community/'.length))||'index.html');if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});return route.fulfill({status:404,body:''});}
 if(u.pathname.endsWith('/aoz-hub-sync-beta')&&r.method()==='POST'){
  const x=r.postDataJSON();const headers={'access-control-allow-origin':'*'};
  if(x.action==='identify'&&identifyGate)await identifyGate;
  if(x.action==='identify'&&identifyDown)return route.fulfill({headers,json:{ok:false,error:'unavailable'}});
  if(x.action==='read'&&readGate)await readGate;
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
});
const p=await c.newPage();await p.goto(home);const f=p.frameLocator('iframe[title="AOZ Community Hub"]');
await p.waitForFunction(()=>window.AOZ_HUB_GUEST_SESSION===false);
const m=f.locator('#hubCity [data-city-stock="0"]');await f.locator('#hubCity').evaluate(()=>{hubShow('city');window.aozFinishSplash?.();});
await m.fill('20000');await p.locator('#status').waitFor({state:'visible'});
await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent==='Сохранено в облаке.');
assert.equal(writes,2);
assert.equal(await m.inputValue(),'20000');
failMode='always';
await m.fill('30000');await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent==='Сохранено на устройстве. Не удалось синхронизировать.',{},{timeout:14000});
assert.equal(writes,6);assert.equal(await m.inputValue(),'30000');
failMode='never';await p.locator('#syncRetry').click();
await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent==='Сохранено в облаке.');
assert.equal(writes,7);assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'30000');

advanceRemote=true;
await m.fill('40000');
await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent.startsWith('Настройки менялись'));
assert.equal(writes,7);assert.equal(await m.inputValue(),'40000');
assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'999');
// A new cloud revision invalidates the choice displayed by the old review.
remote={...remote,revision:'4fdcf54f-6a91-42b1-a5b5-6e38d6d3b52b'};
await p.locator('#syncKeepLocal').click();
await p.locator('#syncKeepLocal').waitFor({state:'visible'});
assert.equal(writes,7);
assert.equal(await m.inputValue(),'40000');
await Promise.all([
 p.waitForEvent('framenavigated',frame=>frame.parentFrame()===p.mainFrame()),
 p.locator('#syncKeepCloud').click()
]);
await f.locator('#hubCity').evaluate(()=>hubShow('city'));
assert.equal(await m.inputValue(),'999');
assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'999');
const writesAfterCloudChoice=writes;
const backup=await p.evaluate(()=>localStorage.getItem('aozHubCloud_v1:7001:recovery'));
assert.equal(JSON.parse(JSON.parse(backup).aozMyCity_v1).profiles.global.stock[0],'40000');

advanceRemote=true;
remoteStock='888';
await m.fill('50000');
await p.locator('#syncKeepLocal').waitFor({state:'visible'});
await p.locator('#syncKeepLocal').click();
await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent==='Сохранено в облаке.');
assert.equal(writes,writesAfterCloudChoice+1);
assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'50000');
assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('aozHubCloud_v1:7001:cloud-recovery'))).revision,'5e24f128-a4fd-41a1-9bc1-59af045cd841');

identifyDown=true;
let releaseIdentify;
identifyGate=new Promise(resolve=>{releaseIdentify=resolve});
const q=await c.newPage();
await q.goto(home);
const guestFrame=q.frameLocator('iframe[title="AOZ Community Hub"]');
await guestFrame.locator('#hubLanguageToggle').waitFor({state:'visible'});
await q.locator('#aozSplash').waitFor({state:'hidden'});
const guestTest=guestFrame.locator('#hubCity');
assert.equal(await guestTest.evaluate(()=>HubPreferenceStorage.getItem('aozMyCity_v1')),null);
await guestTest.evaluate(()=>HubPreferenceStorage.setItem('aozMyCity_v1','guest draft'));
assert.equal(await q.evaluate(()=>localStorage.getItem('aozMyCity_v1')),null);
releaseIdentify();
await q.locator('#status').waitFor({state:'visible'});
assert.equal(await guestTest.evaluate(()=>HubPreferenceStorage.getItem('aozMyCity_v1')),'guest draft');
assert.equal(writes,writesAfterCloudChoice+1);
identifyDown=false;
identifyGate=new Promise(resolve=>{releaseIdentify=resolve});
const r=await c.newPage();
await r.goto(home);
const pendingFrame=r.frameLocator('iframe[title="AOZ Community Hub"]');
const pendingCity=pendingFrame.locator('#hubCity');
const pendingStock=pendingCity.locator('[data-city-stock="0"]');
await pendingCity.evaluate(()=>hubShow('city'));
await pendingStock.fill('123');
releaseIdentify();
await r.locator('#syncOpenAccount').waitFor({state:'visible'});
assert.equal(await pendingStock.inputValue(),'123');
assert.equal(JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock[0],'50000');
await Promise.all([
 r.waitForEvent('framenavigated',frame=>frame.parentFrame()===r.mainFrame()),
 r.locator('#syncOpenAccount').click()
]);
await pendingCity.evaluate(()=>hubShow('city'));
assert.equal(await pendingStock.inputValue(),'50000');
await Promise.all([p.close(), q.close(), r.close()]);
identifyGate=undefined;
const profileKey='aozHubCloud_v1:7001:setting:aozMyCity_v1';
const inventory=()=>JSON.parse(remote.data.aozMyCity_v1).profiles.global.stock;

async function reopenWithCloudStock(previous, incoming){
 const updated=JSON.parse(remote.data.aozMyCity_v1);
 updated.profiles.global.stock[0]=incoming;
 remote={...remote,revision:randomUUID(),data:{...remote.data,aozMyCity_v1:JSON.stringify(updated)}};
 let releaseRead;
 readGate=new Promise(resolve=>{releaseRead=resolve});
 const page=await c.newPage();
 await page.goto(home);
 await page.waitForFunction(()=>window.AOZ_HUB_GUEST_SESSION===false);
 const frame=page.frameLocator('iframe[title="AOZ Community Hub"]');
 const city=frame.locator('#hubCity');
 await city.evaluate(()=>hubShow('city'));
 const first=city.locator('[data-city-stock="0"]'), second=city.locator('[data-city-stock="1"]');
 assert.equal(await first.inputValue(),previous);
 await first.click();
 readGate=undefined;
 releaseRead();
 await page.waitForFunction(([key, stock])=>JSON.parse(localStorage.getItem(key)).profiles.global.stock[0]===stock,[profileKey,incoming]);
 assert.equal(await first.inputValue(),previous,'The open form still holds the earlier revision');
 return {page,city,first,second};
}

const disjoint=await reopenWithCloudStock('50000','999');
await disjoint.second.fill('777');
await disjoint.page.waitForFunction(()=>document.querySelector('#syncStatusText').textContent==='Сохранено в облаке.');
assert.deepEqual(inventory().slice(0,2),['999','777']);
assert.equal(await disjoint.first.inputValue(),'999');
assert.equal(await disjoint.second.evaluate(input=>input===document.activeElement),true);
await disjoint.page.close();

const sameField=await reopenWithCloudStock('999','888');
const writesBeforeConflict=writes;
await sameField.first.fill('1234');
assert.equal(await sameField.first.inputValue(),'888');
assert.equal(inventory()[0],'888');
assert.equal(writes,writesBeforeConflict);
const copies=await sameField.city.evaluate(()=>CityProfile.backups(HubPreferenceStorage));
assert(copies.some(copy=>JSON.parse(copy.raw).profiles.global.stock[0]==='1234'),'The conflicting edit remains in the device backups');
const imported=await sameField.city.evaluate(()=>{
 const data=CityProfile.load(HubPreferenceStorage,db.names).data;
 data.profiles.global.levels.main=30;
 data.profiles.global.target=31;
 data.profiles.global.stock[0]='321';
 return CityProfile.serialize(data,db.names);
});
await sameField.page.evaluate(raw=>localStorage.setItem('aozMyCity_v1',raw),imported);
const transfer=sameField.city.locator('.cpTransfer');
const file=transfer.locator('input[type=file]');
const preview=transfer.locator('[data-city-import-preview]');
const selected={name:'legacy-profile.json',mimeType:'application/json',buffer:Buffer.from(imported)};
await transfer.locator('summary').click();
await file.setInputFiles(selected);
await preview.waitFor({state:'visible'});
assert.match(await preview.textContent(),/Global.*30.*31/);
assert.equal(inventory()[0],'888');
await transfer.locator('.cpImport').getByRole('button',{name:'Отмена',exact:true}).click();
await preview.waitFor({state:'detached'});
assert.equal(writes,writesBeforeConflict);

await file.setInputFiles(selected);
await transfer.getByRole('button',{name:'Заменить профили',exact:true}).click();
await sameField.page.waitForFunction(()=>document.querySelector('#syncStatusText').textContent==='Сохранено в облаке.');
assert.equal(inventory()[0],'321');
assert.equal(await sameField.page.evaluate(()=>localStorage.getItem('aozMyCity_v1')),imported);
const replaced=await sameField.city.evaluate(()=>CityProfile.backups(HubPreferenceStorage));
assert(replaced.some(copy=>JSON.parse(copy.raw).profiles.global.stock[0]==='888'));
console.log('Cloud save: retry, outage, conflicts, guest launch, revision guards and explicit file transfer');

}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
