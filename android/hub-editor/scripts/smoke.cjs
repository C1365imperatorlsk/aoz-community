
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assets=path.resolve('app/src/main/assets'),generated=path.resolve('app/build/generated/editorAssets');
const server=http.createServer((req,res)=>{
 const name=req.url.slice(1).split('?')[0]||'index.html';
 if(!/^[a-zA-Z0-9.-]+$/.test(name)){res.writeHead(404).end();return;}
 const f=[assets,generated].map(a=>path.join(a,name)).find(a=>fs.existsSync(a));
 if(!f){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({headless:true});
 for(const locale of ['ru-RU','en-US','es-ES','vi','ar','zh-TW','hr','it','pt-BR','de','nl','fr','zh-CN','ja','ko','th','tr','pl','ms','id']){
 const page=await browser.newPage({locale,viewport:{width:350,height:360},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>{errors.push(String(e));console.error(locale,'PAGE ERROR',e);});
 await page.addInitScript(()=>{window.HubAndroid={copy:s=>{window.lastCopied=s;return true;}}});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('[data-tool="editor"]').click();
 await page.locator('#quickCopy').waitFor({state:'visible',timeout:8000});
 assert.equal(await page.locator('.quickExtra').evaluate(e=>e.open),false);
 assert.equal(await page.locator('#quickCopy').isDisabled(),true);
 await page.locator('#edText').fill('Привет 🔥');
 await page.locator('#edQuick button').first().click();
 await page.locator('#edToolbar button[data-mask="1"]').click();
 const code=await page.locator('#edCode').inputValue();
 assert.match(code,/\[B\]/);assert.match(code,/E32616FF/);
 assert.equal(await page.locator('#edPreview').innerText(),'Привет 🔥');
 await page.locator('#quickCopy').click();
 assert.equal(await page.evaluate(()=>window.lastCopied),code);
 await page.evaluate(()=>window.hubEditorSetExpanded(true));
 assert.equal(await page.locator('.quickExtra').evaluate(e=>e.open),true);
 await page.evaluate(()=>window.hubEditorSetAutoCollapse(false));
 await page.evaluate(()=>window.hubEditorSetExpanded(false));
 assert.equal(await page.locator('.quickExtra').evaluate(e=>e.open),false);
 await page.locator('#edText').fill('a'.repeat(481));
 assert.equal(await page.locator('#quickCopy').isDisabled(),true);
 assert.equal(await page.locator('#edSplit').isVisible(),true);
 await page.locator('#edSplit').click();
 assert.ok(await page.locator('#edParts .edxPart').count()>=2);
 await page.reload();
 await page.locator('[data-tool="editor"]').click();
 assert.equal((await page.locator('#edText').inputValue()).length,481);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 assert.deepEqual(errors,[]);
 await page.close();console.log(locale,'PASS');
 }
 }finally{if(browser)await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
