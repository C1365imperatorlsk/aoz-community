const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assets=path.resolve('app/src/main/assets'),generated=path.resolve('app/build/generated/editorAssets');
const ctx=vm.createContext({});for(const f of ['assistant-dict.js','assistant-tools-dict.js','assistant-i18n.js','editor-i18n.js'])vm.runInContext(fs.readFileSync(path.join(assets,f),'utf8'),ctx);
const D=vm.runInContext('HubAssistantLocales',ctx),E=vm.runInContext('HubEditorExtraLocales',ctx);
assert.equal(D.codes.length,20);assert.equal(Object.keys(E).length,10);
const expected=Object.keys(D.dict.en).sort();
for(const code of D.codes){
 assert.deepEqual(Object.keys(D.dict[code]).sort(),expected);
 assert.ok(Object.values(D.dict[code]).every(v=>typeof v==='string'&&v.trim().length>0));
 assert.equal(D.editorQuick(code).length,6);
}
const res=path.resolve('app/src/main/res'),native=fs.readdirSync(res).filter(n=>n.startsWith('values')&&fs.existsSync(path.join(res,n,'strings.xml')));
assert.equal(native.length,20);
const resourceKeys=f=>[...fs.readFileSync(f,'utf8').matchAll(/<string name="([^"]+)">/g)].map(x=>x[1]).sort();
const base=resourceKeys(path.join(res,'values','strings.xml'));
for(const n of native)assert.deepEqual(resourceKeys(path.join(res,n,'strings.xml')),base);
const server=http.createServer((req,res)=>{const name=req.url.slice(1).split('?')[0]||'index.html';if(!/^[a-zA-Z0-9.-]+$/.test(name)){res.writeHead(404).end();return;}const f=[assets,generated].map(a=>path.join(a,name)).find(a=>fs.existsSync(a));if(!f){res.writeHead(404).end();return;}res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({headless:true});
 for(const code of D.codes){
 const p=await browser.newPage({locale:D.tag(code),viewport:{width:350,height:400},isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>{errors.push(String(e));console.error(code,e);});
 await p.addInitScript(({code})=>{
 localStorage.setItem('assistantLanguage',code);
 let timers=[],seq=0;
 window.HubAndroid={setLanguage:()=>{},openTranslator:()=>{window.translatorOpened=(window.translatorOpened||0)+1;return true;},copy:s=>true,listEntries:()=>JSON.stringify({rows:[],total:0,more:false}),folders:()=> '[]',listTimers:()=>JSON.stringify(timers),exactTimers:()=>false,timerNotifications:()=>false,openTimerSettings:()=>{},createTimer:(title,duration,warn,sound,vibration,doneText,warningText)=>{const now=Date.now();timers.push({id:String(++seq),title,start:now,end:now+duration,duration,warn,sound,vibration,done:false,doneText,warningText});return 'ok';},restartTimer:id=>{const t=timers.find(x=>x.id===id);t.start=Date.now();t.end=t.start+t.duration;return 'ok';},removeTimer:id=>{timers=timers.filter(x=>x.id!==id);return 'ok';},copyCalculation:s=>{window.lastCopied=s;return 'ok';}};
 },{code});
 await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>document.body.dataset.fitMode==='large');
 assert.equal(await p.locator('html').getAttribute('dir'),code==='ar'?'rtl':'ltr');
 assert.equal(await p.locator('.haTile:visible').count(),6);
 assert.equal(await p.locator('.haTile .haSoon').count(),0);
 assert.equal(await p.locator('[data-tool="clip"] strong').textContent(),D.t(code,'Clipboard'));
 assert.equal(await p.locator('[data-tool="timers"] strong').textContent(),D.t(code,'Timers'));
 assert.equal(await p.locator('[data-tool="calc"] strong').textContent(),D.t(code,'Calculators'));
 assert.equal(await p.locator('#haLanguage .haFlag').textContent(),D.flags[code]);
 await p.locator('#haLanguage').click();assert.equal(await p.locator('.haLangList button').count(),20);
 for(const c of D.codes)assert.equal(await p.locator('.haLangList [data-language="'+c+'"] .haFlag').textContent(),D.flags[c]);
 await p.locator('.haLangList [data-language="'+code+'"]').click();
 await p.setViewportSize({width:285,height:370});await p.waitForFunction(()=>document.body.dataset.fitMode==='medium');
 assert.equal(await p.locator('.haTile:visible').count(),6);assert.equal(await p.locator('#haMoreTools').count(),0);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight>innerHeight),'medium menu should scroll');
 await p.locator('[data-tool="note"]').scrollIntoViewIfNeeded();assert.ok(await p.evaluate(()=>scrollY>0));
 await p.locator('[data-tool="note"]').click();await p.locator('#assistantNav button').click();
 await p.locator('#haToolOrder').click();assert.equal(await p.locator('.haOrderRow').count(),6);
 const before=await p.locator('.haOrderRow').evaluateAll(a=>a.map(e=>e.dataset.key));
 await p.locator('.haOrderRow').nth(1).locator('[data-move="up"]').click();
 await p.locator('#haOrderSave').click();
 const after=await p.locator('.haTile').evaluateAll(a=>a.map(e=>e.dataset.tool));
 assert.deepEqual(after,[before[1],before[0],...before.slice(2)]);
 await p.reload();await p.waitForFunction(()=>document.body.dataset.fitMode==='medium');assert.deepEqual(await p.locator('.haTile').evaluateAll(a=>a.map(e=>e.dataset.tool)),after);
 await p.setViewportSize({width:270,height:285});await p.waitForFunction(()=>document.body.dataset.fitMode==='medium'&&document.body.dataset.fitShort==='true');
 assert.equal(await p.locator('.haTile:visible').count(),6);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight>innerHeight),'short medium must scroll');
 await p.setViewportSize({width:250,height:235});await p.waitForFunction(()=>document.body.dataset.fitMode==='list');
 assert.equal(await p.locator('.haTile:visible').count(),6);assert.equal(await p.locator('#haMoreTools').count(),0);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.locator('[data-tool="calc"]').click();await p.locator('#assistantNav button').click();
 await p.setViewportSize({width:350,height:400});await p.waitForFunction(()=>document.body.dataset.fitMode==='large');assert.equal(await p.locator('.haTile:visible').count(),6);
 
 await p.locator('[data-tool="timers"]').click();
 assert.equal(await p.locator('.haNotice').count(),2);
 await p.locator('.haTimerList>.haPrimary').click();await p.locator('.haPresetList button').first().click();
 const timerTitle=await p.locator('.haToolForm input').first().inputValue();assert.equal(timerTitle,D.t(code,'Shield'));
 await p.locator('.haToolForm .haPrimary').click();
 assert.equal(await p.locator('.haTimerCard').count(),1);assert.equal(await p.locator('.haTimerTitle').textContent(),D.t(code,'Shield'));
 await p.locator('.haTimerActions button').first().click();assert.equal(await p.locator('.haTimerCard').count(),1);
 await p.locator('.haTimerActions button').last().click();await p.locator('.haConfirm .haDanger').click();assert.equal(await p.locator('.haTimerCard').count(),0);
 await p.locator('#assistantNav button').click();await p.locator('[data-tool="calc"]').click();
 assert.equal(await p.locator('[data-calc]').count(),5);
 await p.locator('[data-calc="Basic calculator"]').click();
 assert.equal(await p.locator('.haCalcKey').count(),20);
 for(const key of ['1','2','÷','3','='])await p.locator('.haCalcKey[data-key="'+key+'"]').click();
 assert.equal(await p.locator('.haCalcValue').textContent(),'4');
 await p.locator('#haCalcCopy').click();assert.equal(await p.evaluate(()=>window.lastCopied),'4');
 await p.locator('.haToolActions button').click();await p.locator('[data-calc="Resources"]').click();await p.locator('.haRowBox input').nth(0).fill('99999999999999999999');await p.locator('.haRowBox input').nth(1).fill('3');await p.locator('.haToolForm>.haPrimary').click();await p.locator('.haResult button').click();assert.equal(await p.evaluate(()=>window.lastCopied),'299999999999999999997');
 await p.locator('.haToolActions button').click();await p.locator('[data-calc="Speedups"]').click();await p.locator('.haRowBox input').nth(4).fill('12');await p.locator('.haToolForm>.haPrimary').click();assert.equal(await p.locator('.haResult strong').textContent(),'01:00:00');
 await p.locator('.haToolActions button').click();await p.locator('[data-calc="Percentages"]').click();await p.locator('.haToolForm input').nth(0).fill('120');await p.locator('.haToolForm input').nth(1).fill('20');await p.locator('.haToolForm>.haPrimary').click();await p.locator('.haResult button').click();assert.equal(await p.evaluate(()=>window.lastCopied),'144');
 await p.locator('.haToolActions button').click();await p.locator('[data-calc="Server time"]').click();await p.locator('.haToolForm input').nth(0).fill('5.5');await p.locator('input[type="datetime-local"]').fill('2026-12-07T18:00');await p.locator('.haToolForm>.haPrimary').click();assert.notEqual(await p.locator('.haResult strong').textContent(),'—');
 await p.locator('#assistantNav button').click();await p.locator('[data-tool="note"]').click();assert.equal(await p.locator('.haBackups summary').textContent(),D.t(code,'Backup'));
 await p.locator('#assistantNav button').click();await p.locator('[data-tool="clip"]').click();assert.equal(await p.locator('#haImport span').textContent(),D.t(code,'Import current clipboard'));
 await p.locator('#assistantNav button').click();await p.locator('[data-tool="translator"]').click();assert.equal(await p.evaluate(()=>window.translatorOpened),1);assert.ok((await p.locator('.haPlanned').textContent()).includes(D.t(code,'Opening translator…')));await p.evaluate(()=>hubAssistantGoHome());assert.equal(await p.locator('.haTile').count(),6);
 assert.deepEqual(errors,[]);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.close();console.log(code,'full package UI PASS');
 }
 // Native preference must be updated before reloading; storage alone is not authoritative.
 const switching=await browser.newPage({locale:'en-US',viewport:{width:350,height:400},isMobile:true,hasTouch:true});
 await switching.addInitScript(()=>{
   window.HubAndroid={getLanguage:()=>sessionStorage.getItem('nativeLocale')||'en',changeLanguage:code=>{sessionStorage.setItem('nativeLocale',code);setTimeout(()=>location.reload(),0);return true;},openTranslator:()=>true,modelStateLabel:()=> 'No model connected',modelActionLabel:()=> 'Connect model',openModelSettings:()=>{window.modelSetupOpened=true;}};
 });
 await switching.goto('http://127.0.0.1:'+server.address().port);
 for(const c of D.codes){
   const current=await switching.locator('html').getAttribute('lang');
   if(current!==c){await switching.locator('#haLanguage').click();await switching.locator('.haLangList [data-language="'+c+'"]').click();await switching.waitForFunction(x=>document.documentElement.lang===x,c);}
   assert.equal(await switching.locator('[data-tool="clip"] strong').textContent(),D.t(c,'Clipboard'));
   assert.equal(await switching.locator('html').getAttribute('dir'),c==='ar'?'rtl':'ltr');
   assert.equal(await switching.evaluate(()=>window.HubAndroid.getLanguage()),c);
 }
 await switching.locator('[data-tool="translator"]').click();
 await switching.evaluate(()=>window.hubAssistantTranslatorFailed());
 await switching.locator('.haPlanned .haPrimary').click();
 assert.equal(await switching.evaluate(()=>window.modelSetupOpened),true);
 await switching.close();
 console.log('Language switching and independent model setup PASS');
 console.log('Locale contract PASS:',D.codes.length,'languages,',expected.length,'web strings each,',base.length,'native strings each');
 }finally{if(browser)await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});