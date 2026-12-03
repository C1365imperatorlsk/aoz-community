const {chromium}=require('playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const site=fs.realpathSync(process.argv[2]);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM});
 try{
  for(const lang of ['ja','ko','th'])for(const width of [320,360]){
   const page=await browser.newPage({viewport:{width,height:740},locale:lang,serviceWorkers:'block'});
   await page.addInitScript(()=>{localStorage.setItem('aozHubAnalyticsConsent_v2','no')});
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!=='http://localhost'||route.request().method()!=='GET')return route.abort();
    const f=path.resolve(site,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!f.startsWith(site+path.sep)||!fs.existsSync(f))return route.fulfill({status:404,body:''});
    return route.fulfill({path:f});
   });
   for(const file of ['/','/privacy.html']){
    await page.goto('http://localhost'+file+'?packPreview='+lang);
    if(file==='/')assert.equal(await page.locator('#localPackPreviewLanguage').inputValue(),lang);
    else assert.equal(await page.locator('html').getAttribute('lang'),lang);
    const layout=await page.evaluate(({file,lang})=>{
     const script={ja:/[ぁ-ヿ一-龯]/,ko:/[가-힣]/,th:/[ก-๙]/}[lang];
     const candidates=[...document.querySelectorAll(file==='/'?'button,p,h1,h2,span':'p')];
     const visible=candidates.filter(n=>n.clientWidth&&n.clientHeight&&script.test(n.textContent)&&n.children.length===0);
     const wrapped=visible.filter(n=>{
      const r=document.createRange();r.selectNodeContents(n);
      return new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size>1;
     });
     const clipped=wrapped.filter(n=>n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+2).map(n=>n.textContent);
     return {overflow:document.documentElement.scrollWidth-innerWidth,wrapped:wrapped.length,clipped};
    },{lang,file});
    console.log(lang,width,file,JSON.stringify(layout));
    assert.ok(layout.overflow<=1);assert.ok(!layout.clipped.length);
    if(file!=='/')assert.ok(layout.wrapped>0);
   }
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
