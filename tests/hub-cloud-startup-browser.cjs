const {chromium}=require('playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),home='https://c1365imperatorlsk.github.io/aoz-community/';
const oldRev='57c4bd23-800f-468a-b8db-117e98c1f1f0',newRev='5e24f128-a4fd-41a1-9bc1-59af045cd841';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await b.newContext({viewport:{width:390,height:840},isMobile:true,serviceWorkers:'block'});
  let unblock, waiting=true, writes=0, opens=0;
  const gate=new Promise(ok=>{unblock=ok});
  await c.addInitScript(oldRev=>{
   if(window.top!==window||sessionStorage.getItem('fixture-seeded'))return;
   sessionStorage.setItem('fixture-seeded','1');
   localStorage.setItem('aozHubCloud_v1:7001:setting:aozHubManualLang','en');
   localStorage.setItem('aozHubCloud_v1:7001:base',JSON.stringify({revision:oldRev,data:{aozHubManualLang:'en'}}));
  },oldRev);
  await c.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(u.hostname==='telegram.org')return route.fulfill({contentType:'application/javascript',body:"window.Telegram={WebApp:{platform:'android',initData:'hash=01&user=%7B%22id%22%3A7001%7D',initDataUnsafe:{user:{id:7001,language_code:'ru'}},ready(){},expand(){}}}"});
   if(u.href.startsWith(home)){
    const f=path.resolve(root,decodeURIComponent(u.pathname.slice('/aoz-community/'.length))||'index.html');
    return f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile()?route.fulfill({path:f}):route.fulfill({status:404,body:''});
   }
   const headers={'access-control-allow-origin':'*'};
   if(u.pathname.endsWith('/aoz-hub-sync-beta')&&r.method()==='POST'){
    const x=r.postDataJSON();
    if(x.action==='identify')return route.fulfill({headers,json:{ok:true,accountId:'7001'}});
    if(x.action==='write')writes++;
    if(x.action==='read'&&waiting)await gate;
    return route.fulfill({headers,json:{ok:true,accountId:'7001',profile:{revision:newRev,updatedAt:new Date().toISOString(),data:{aozHubManualLang:'ru'}}}});
   }
   if(u.pathname.endsWith('/aoz-usage')&&r.method()==='POST')opens+=r.postDataJSON().app_open||0;
   return route.fulfill({headers,json:{ok:false}});
  });
  const p=await c.newPage();await p.goto(home);await p.waitForURL('**/preview/hub-cloud.html?*');
  const f=p.frameLocator('iframe[title="AOZ Community Hub"]');
  assert.equal(await f.locator('#lang').inputValue(),'en','cached verified device copy is usable before remote responds');
  // User interaction, not a synthetic event, must block initial remote hydration.
  await f.locator('#hubLanguageToggle').click();
  waiting=false;unblock();
  await p.waitForFunction(()=>document.querySelector('#syncStatusText').textContent.startsWith('Settings are ready'));
  assert.equal(await f.locator('#lang').inputValue(),'en');
  const navigated=p.waitForEvent('framenavigated',q=>q.parentFrame()!==null&&q.url().includes('/hub-app.html'));
  await p.locator('#syncRetry').click();await navigated;
  await p.waitForFunction(()=>document.querySelector('iframe[title="AOZ Community Hub"]').contentDocument?.querySelector('#lang')?.value==='ru');
  assert.equal(await f.locator('#lang').inputValue(),'ru');
  assert.equal(writes,0);
  await p.waitForTimeout(10500);
  assert.equal(opens,1,'a single metric for an in-launch refresh');
  console.log('Cloud startup: verified local copy usable during delayed read, interaction defers hydration, explicit retry, one app_open');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
