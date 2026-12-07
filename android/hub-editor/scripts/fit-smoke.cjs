const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assets=path.resolve('app/src/main/assets'),generated=path.resolve('app/build/generated/editorAssets');
const server=http.createServer((req,res)=>{const name=req.url.slice(1).split('?')[0]||'index.html';if(!/^[a-zA-Z0-9.-]+$/.test(name)){res.writeHead(404).end();return;}const f=[assets,generated].map(a=>path.join(a,name)).find(a=>fs.existsSync(a));if(!f){res.writeHead(404).end();return;}res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({headless:true});let checks=0;
 for(const locale of ['ru','en','ar','de','zh-CN','ja']){
 const p=await browser.newPage({locale,viewport:{width:380,height:650},isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.addInitScript(()=>{window.reports=[];window.HubAndroid={setLanguage:()=>{},reportContentSize:(height,width,generation,editing)=>reports.push({height,width,generation,editing}),listEntries:()=>JSON.stringify({rows:[],total:0,more:false}),folders:()=> '[]',listTimers:()=> '[]',exactTimers:()=>true,timerNotifications:()=>true,copy:()=>true};});
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.evaluate(()=>window.hubFitConfigure(380,650,1));
 await p.waitForFunction(()=>reports.some(x=>x.generation===1));
 const home=await p.evaluate(()=>reports.at(-1));assert.equal(home.generation,1);assert.ok(home.height<650&&home.height>200);checks++;
 await p.setViewportSize({width:380,height:home.height});
 await p.waitForTimeout(100);assert.equal(await p.locator('body').getAttribute('data-fit-mode'),'large');assert.equal(await p.locator('.haTile:visible').count(),6);checks++;
 await p.locator('[data-tool="note"]').click();await p.waitForFunction(h=>reports.at(-1).height<h,home.height);
 const note=await p.evaluate(()=>reports.at(-1));assert.ok(note.height<home.height);checks++;
 await p.setViewportSize({width:380,height:note.height});await p.waitForTimeout(100);
 assert.equal(await p.locator('body').getAttribute('data-fit-mode'),'large');checks++;
 await p.locator('.haPrimary').click();await p.locator('.haForm textarea').focus();
 await p.waitForFunction(()=>reports.at(-1).editing===true);checks++;
 await p.locator('.haForm textarea').blur();await p.waitForFunction(()=>reports.at(-1).editing===false);checks++;
 await p.locator('#assistantNav button').click();await p.waitForFunction(h=>reports.at(-1).height>=h,home.height-3);checks++;
 await p.setViewportSize({width:285,height:370});await p.evaluate(()=>hubFitConfigure(285,370,2));await p.waitForFunction(()=>reports.at(-1).generation===2);
 assert.equal(await p.locator('body').getAttribute('data-fit-mode'),'medium');assert.equal(await p.locator('.haTile:visible').count(),6);
 const medium=await p.evaluate(()=>reports.at(-1));await p.setViewportSize({width:285,height:Math.min(370,medium.height)});await p.waitForTimeout(80);assert.equal(await p.locator('body').getAttribute('data-fit-mode'),'medium');checks++;
 assert.equal(await p.locator('#haMoreTools').count(),0);await p.locator('[data-tool="note"]').scrollIntoViewIfNeeded();await p.locator('[data-tool="note"]').click();await p.waitForFunction(h=>reports.at(-1).height<h,medium.height);checks++;
 await p.locator('#assistantNav button').click();await p.setViewportSize({width:250,height:235});await p.evaluate(()=>hubFitConfigure(250,235,3));await p.waitForFunction(()=>reports.at(-1).generation===3);
 assert.equal(await p.locator('body').getAttribute('data-fit-mode'),'list');assert.equal(await p.locator('.haTile:visible').count(),6);checks++;
 await p.locator('[data-tool="editor"]').click();await p.waitForFunction(()=>!document.getElementById('quick').hidden);assert.ok(await p.evaluate(()=>document.querySelector('main').getBoundingClientRect().height>=document.querySelector('#hubEditor').getBoundingClientRect().height+document.getElementById('quick').getBoundingClientRect().height));checks++;
 assert.deepEqual(errors,[]);await p.close();console.log(locale,'fit UI PASS');
 }
 console.log('Auto-fit browser scenarios passed:',checks);
 }finally{if(browser)await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});