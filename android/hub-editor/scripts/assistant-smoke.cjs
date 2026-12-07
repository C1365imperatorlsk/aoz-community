const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assets=path.resolve('app/src/main/assets'),generated=path.resolve('app/build/generated/editorAssets');
const server=http.createServer((req,res)=>{const name=req.url.slice(1).split('?')[0]||'index.html';if(!/^[a-zA-Z0-9.-]+$/.test(name)){res.writeHead(404).end();return;}const f=[assets,generated].map(a=>path.join(a,name)).find(a=>fs.existsSync(a));if(!f){res.writeHead(404).end();return;}res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({headless:true});
 for(const locale of ['ru-RU','en-US']){const p=await browser.newPage({locale,viewport:{width:350,height:400},isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>{errors.push(String(e));console.error(e);});
 await p.addInitScript(()=>{
 let rows=[],seq=0;const long='Long <script>not code</script> текст 🔥 '.repeat(2200);
 function create(kind,title,text,source){const row={id:++seq,kind,title,text,source,length:text.length,pinned:false,time:Date.now()};rows.push(row);return row;}
 window.HubAndroid={copy:s=>{window.lastCopied=s;if(!rows.some(r=>r.kind==='clip'&&r.text===s))create('clip','',s,'editor');return true;},
 importClipboard:()=>{if(rows.some(r=>r.text===long))return 'duplicate';create('clip','',long,'import');return 'ok';},
 folders:()=>JSON.stringify([...new Set(rows.filter(r=>r.kind==='note').map(r=>r.folder).filter(Boolean))]),
 listEntries:(kind,q,pinned,offset,folder)=>{const f=rows.filter(r=>r.kind===kind&&(!folder||r.folder===folder)&&(!pinned||r.pinned)&&(r.title+' '+r.text).toLowerCase().includes(q.toLowerCase())).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.id-a.id);return JSON.stringify({rows:f.slice(offset,offset+30).map(r=>({...r,text:r.text.slice(0,240)})),total:f.length,more:f.length>offset+30});},
 getEntry:id=>JSON.stringify(rows.find(r=>r.id===id)||null),pinEntry:(id,pin)=>{rows.find(r=>r.id===id).pinned=pin;return true;},deleteEntry:id=>{rows=rows.filter(r=>r.id!==id);return true;},
 saveNote:(id,title,text,folder,color)=>{if(id){const x=rows.find(r=>r.id===id);Object.assign(x,{title,text,length:text.length,folder,color});}else Object.assign(create('note',title,text,'note'),{folder,color});return 'ok';},
 editClip:(id,text)=>{const x=rows.find(r=>r.id===id);Object.assign(x,{text,length:text.length});return 'ok';},
 copyEntry:id=>{window.lastCopied=rows.find(r=>r.id===id).text;return 'ok';}};
 });
 await p.goto('http://127.0.0.1:'+server.address().port);assert.equal(await p.locator('.haTile').count(),6);assert.equal(await p.locator('#quick').isVisible(),false);
 await p.locator('[data-tool="clip"]').click();await p.locator('#haImport').click();assert.equal(await p.locator('.haEntry').count(),1);
 await p.locator('#haImport').click();assert.equal(await p.locator('.haEntry').count(),1);
 await p.locator('.haExpand').click();assert.ok((await p.locator('.haEntryText').textContent()).length>50000);assert.equal(await p.locator('.haEntryText script').count(),0);
 await p.locator('.haExpand').click();assert.ok((await p.locator('.haEntryText').textContent()).length<=240);
 await p.locator('.haActions .haMini').nth(1).click();await p.locator('.haTabs button').nth(1).click();assert.equal(await p.locator('.haEntry').count(),1);
 await p.locator('#haSearch').fill('no match');await p.waitForTimeout(300);assert.equal(await p.locator('.haEntry').count(),0);
 await p.locator('#assistantNav button').click();await p.locator('[data-tool="note"]').click();await p.locator('.haPrimary').click();
 await p.locator('.haForm input').first().fill('Alliance');await p.locator('.haForm input').nth(1).fill('War');await p.locator('.haColorSwatch').nth(2).click();await p.locator('.haForm textarea').fill('X:123 Y:456');await p.locator('.haForm .haPrimary').click();assert.equal(await p.locator('.haEntry').count(),1);assert.equal(await p.locator('.haNote').getAttribute('data-color'),'2');await p.locator('select.haSearch').selectOption('War');assert.equal(await p.locator('.haNote').count(),1);
 await p.locator('.haActions .haMini').nth(0).click();assert.equal(await p.locator('#edText').inputValue(),'X:123 Y:456');assert.equal(await p.locator('#quickCopy').isVisible(),true);
 await p.locator('#quickCopy').click();assert.equal(await p.evaluate(()=>window.lastCopied),'X:123 Y:456');
 await p.locator('#assistantNav button').click();await p.locator('[data-tool="clip"]').click();assert.equal(await p.locator('.haEntry').count(),2);
 await p.locator('.haActions .haMini').last().click();await p.locator('.haConfirm .haDanger').click();assert.equal(await p.locator('.haEntry').count(),1);
 assert.deepEqual(errors,[]);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));console.log(locale,'assistant UI PASS');await p.close();
 }
 }finally{if(browser)await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});