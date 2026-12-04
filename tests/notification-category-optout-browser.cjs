const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const { chromium }=require('playwright-core');
const root=path.resolve(__dirname,'..');
const home='https://c1365imperatorlsk.github.io/aoz-community/';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const seen=[];
  await p.route('**/*',r=>{
   const u=r.request().url();
   if(u.startsWith('https://telegram.org/js/telegram-web-app.js'))return r.fulfill({contentType:'application/javascript',body:`window.Telegram={WebApp:{initData:'signed-fixture',initDataUnsafe:{start_param:'unsub_v1',user:{id:101,language_code:'ru'}},ready(){},expand(){},requestWriteAccess(){throw Error('Unexpected permission prompt')}}}`});
   if(u.startsWith(home)){
    const f=path.resolve(root,new URL(u).pathname.slice('/aoz-community/'.length)||'index.html');
    return f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404,body:''});
   }
   if(u.endsWith('/aoz-notifications')){
    const a=r.request().postDataJSON();seen.push(a);
    return r.fulfill({headers:{'access-control-allow-origin':'*'},json:{ok:true,owner:false,promo:false,preferences:{language:'ru',v1:false,v3:true,global_codes:false,news:true}}});
   }
   return r.abort();
  });
  await p.goto(home);
  await p.evaluate(()=>window.aozFinishSplash?.());
  const button=p.getByRole('button',{name:'Отписаться от China V1',exact:true});
  assert.equal(await button.isVisible(),true);
  assert.equal(seen.some(x=>x.action==='unsubscribe_category'),false);
  await button.click();
  await p.getByText('Подписка отключена: China V1',{exact:true}).waitFor();
  assert.deepEqual(seen.filter(x=>x.action==='unsubscribe_category'),[{action:'unsubscribe_category',initData:'signed-fixture',category:'v1',confirm:true}]);
  assert.equal(seen.some(x=>x.action==='save'),false);
  assert.equal(await p.locator('#ntV1').isChecked(),false);
  assert.equal(await p.locator('#ntV3').isChecked(),true);
  assert.equal(await p.locator('#ntNews').isChecked(),true);
  console.log('Targeted opt-out is confirm-only, updates V1 alone and leaves V3/Hub on');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
