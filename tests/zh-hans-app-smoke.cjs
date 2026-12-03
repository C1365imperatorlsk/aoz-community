const fs=require('node:fs');const {chromium}=require('playwright');const assert=require('node:assert/strict');
const base='http://127.0.0.1:8473/';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 try{
  for(const enabled of [false,true]){
   const page=await browser.newPage({viewport:{width:390,height:820},isMobile:true,locale:'zh-CN',hasTouch:true,reducedMotion:'reduce'});
   const errors=[],warnings=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='warning')warnings.push(m.text())});
   await page.route('**/*',async route=>{
    const url=route.request().url();
    if(!url.startsWith(base))return route.abort();
    if(enabled&&url.includes('/data/hub-locales.js')){
      const body=fs.readFileSync('data/hub-locales.js','utf8').replace("['zh-hans','zh-Hans','简体中文','🇨🇳',false]","['zh-hans','zh-Hans','简体中文','🇨🇳',true]");
      return route.fulfill({status:200,contentType:'application/javascript',body});
    }
    const name=new URL(url).pathname.slice(1)||'index.html';
    if(name.split('/').some(n=>n==='..'))return route.abort();
    if(!fs.existsSync(name)||!fs.statSync(name).isFile())return route.fulfill({status:404,body:''});
    const type=name.endsWith('.js')||name.endsWith('.mjs')?'application/javascript':name.endsWith('.css')?'text/css':name.endsWith('.json')?'application/json':name.endsWith('.html')?'text/html':name.endsWith('.svg')?'image/svg+xml':name.endsWith('.webp')?'image/webp':name.endsWith('.png')?'image/png':'application/octet-stream';
    return route.fulfill({status:200,contentType:type,path:name});
   });
   await page.goto(base,{waitUntil:'load'});
   const out=await page.evaluate(()=>({
    value:document.getElementById('lang').value,title:document.documentElement.lang,
    visible:document.querySelector('main')?.innerText.slice(0,420),
    picker:document.querySelector('#hubLanguageToggle')?.getAttribute('aria-label'),
    tileTitles:[...document.querySelectorAll('#homeCalcTiles button')].map(x=>x.innerText),
    cityScreen:hubScreens.city
   }));
   assert.deepEqual(errors,[]);
   assert.ok(!warnings.some(w=>w.includes('city profile initialization')));
   assert.equal(out.cityScreen,'hubCity');
   assert.equal(out.value,enabled?'zh-hans':'en');
   assert.equal(out.title,enabled?'zh-Hans':'en');
   assert.match(out.picker,enabled?/选择语言/:/Choose language/);
   assert.match(out.visible,enabled?/我的工具/:/My tools/);
   const query=page.locator('.at-searchline input');
   await query.fill(enabled?'远程武器':'Long-Range Weapons');
   const result=page.locator('#aozTacticalResults .at-result-item').filter({hasText:enabled?/远程武器/:/Long-Range Weapons/});
   assert.ok(await result.count()>0,'localized search result');
   await query.fill('');

   await page.evaluate(()=>hubShow('city',false));
   assert.equal(await page.locator('#hubCity').isVisible(),true);
   assert.match(await page.locator('#hubCity').innerText(),enabled?/我的城市/:/My City/i);
   await page.evaluate(()=>hubShow('home',false));
   assert.match(await page.locator('#hubHome .legalWarn').first().innerText(),enabled?/第三方/:/third-party/i);
   await page.evaluate(()=>hubShow('install',false));
   assert.match(await page.locator('#hubInstall').innerText(),enabled?/在 iPhone 上安装/:/iPhone/);
   await page.goto(base+'privacy.html?lang=zh-CN',{waitUntil:'load'});
   assert.match(await page.locator('#privacy').innerText(),enabled?/隐私政策/:/Privacy policy/i);
   await page.goto(base+'privacy.html?lang=zh-TW',{waitUntil:'load'});
   assert.match(await page.locator('#privacy').innerText(),/隱私/);
   assert.deepEqual(errors,[]);
   console.log('Gate '+enabled+': home, My City, installation, both Chinese privacy routes OK');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
