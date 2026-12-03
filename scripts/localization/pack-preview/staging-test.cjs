'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright-core');

(async()=>{
  const site=fs.mkdtempSync(path.join(os.tmpdir(),'aoz-static-check-'));
  const server=http.createServer((req,res)=>{
    if(req.method!=='GET'){res.writeHead(405);return res.end();}
    const url=new URL(req.url,'http://stage.test');
    const relative=url.pathname.replace(/^\/hub\//,'');
    const file=path.resolve(site,relative||'index.html');
    if(!url.pathname.startsWith('/hub/')||!file.startsWith(site+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
    const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'};
    res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  let browser;
  try{
    execFileSync('unzip',['-q',path.resolve(process.argv[2]),'-d',site]);
    assert(!fs.existsSync(path.join(site,'backend')));
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    const origin='http://stage.test:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP stage.test 127.0.0.1']});
    const context=await browser.newContext({locale:'fi-FI',serviceWorkers:'block'});
    const blocked=[],errors=[];
    await context.route('**/*',route=>{
      const req=route.request();
      if(!['http:','https:'].includes(new URL(req.url()).protocol))return route.continue();
      if(req.method()==='GET'&&new URL(req.url()).origin===origin)return route.continue();
      blocked.push(req.method()+' '+new URL(req.url()).origin);return route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    const home=origin+'/hub/';
    await page.goto(home);
    assert.equal(await page.locator('#lang').inputValue(),'en');
    const ids=await page.evaluate(()=>Array.from(HubLocales.supported));
    assert.deepEqual(ids,['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id']);
    for(const id of ids){
      await page.locator('#hubLanguageToggle').click();
      await Promise.all([page.waitForNavigation(),page.locator('.hlpOption[data-language="'+id+'"]').click()]);
      assert.equal(page.url(),home);
      assert.equal(await page.locator('#lang').inputValue(),id);
      assert.equal(await page.locator('html').getAttribute('lang'),id==='zh'?'zh-Hant':id==='zh-hans'?'zh-Hans':id);
      assert.equal(await page.locator('#localPackPreviewLanguage').count(),0);
    }
    for(const [route,selector] of [['privacy.html','#language'],['technology-preview.html','#language'],['island-preview.html','#locale']]){
      await page.goto(home+route);assert.equal(await page.locator(selector).inputValue(),'id');
      assert.equal(await page.locator('html').getAttribute('lang'),'id');
    }
    await page.goto(home);
    await page.locator('.at-navbtn').nth(1).click();
    await page.locator('.at-open:visible').filter({hasText:'Artefak'}).first().click();
    const nested=page.frameLocator('#hub-artifacts iframe');
    await nested.locator('[data-mode="sets"]').click();
    assert(await nested.locator('.artset').count()>0);
    assert.equal(await nested.locator('html').getAttribute('lang'),'id');
    assert.deepEqual(errors,[]);
    assert.deepEqual(blocked,[]);
    console.log('ZIP served under /hub/ on stage.test: 20 native choices, clean fallback, three standalone pages and nested sets passed; no external request or write.');
  }finally{
    if(browser)await browser.close();
    if(server.listening)await new Promise(ok=>server.close(ok));
    fs.rmSync(site,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
