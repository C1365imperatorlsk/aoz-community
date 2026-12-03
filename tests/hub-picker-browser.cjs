'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const base = 'http://aoz.test';
(async () => {
 const b = await chromium.launch({executablePath:process.env.AOZ_CHROMIUM, args:['--no-sandbox','--disable-dev-shm-usage']});
 try {
 const p = await b.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
 await p.route('**/*', route => {
   const u = new URL(route.request().url());
   if (u.origin !== base) return route.abort();
   const file = path.join(__dirname,'..',u.pathname === '/' ? 'index.html' : u.pathname);
   if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404,body:'Not found'});
   const contentType = file.endsWith('.mjs') || file.endsWith('.js') ? 'application/javascript' : undefined;
   return route.fulfill({path:file,contentType});
 });

 await p.goto(base+'/collections/artifacts.html?lang=ru');
 await p.locator('[data-mode=upgrade]').click();
 const pair=p.locator('.art-plan-pair'), lists=pair.locator('.hub-picker-trigger');
 await lists.first().waitFor({timeout:3500});
 assert.equal(await lists.count(),2);
 const values=await pair.locator('select').first().locator('option').allTextContents();
 assert(values.some(x=>x.includes('1/3')));
 await lists.first().click();
 assert.deepEqual(await pair.getByRole('listbox').getByRole('option').allTextContents(),values);
 const max=values.at(-1);
 await p.keyboard.press('End');
 await p.keyboard.press('Enter');
 assert.equal(await lists.first().textContent(),max);
 assert.equal(await pair.locator('select').last().locator('option').count(),1);
 await lists.first().click(); await p.keyboard.press('Home'); await p.keyboard.press('Escape');
 assert.equal(await lists.first().textContent(),max);
 assert.equal(await lists.first().getAttribute('aria-expanded'),'false');

 await p.setContent('<html dir="rtl"><body><form><label for="p">Stage</label><select id="p" name="stage" required><option value="">Pick</option><option disabled value="bad">Disabled</option><option value="a">A</option></select><button type="submit">Submit</button></form><select hidden id="hidden"><option>hidden</option></select><input type="file"></body></html>');
 await p.addStyleTag({url:base+'/data/hub-picker.css'});
 await p.addScriptTag({url:base+'/data/hub-picker.js'});
 const source=p.locator('#p'), picker=p.getByRole('combobox',{name:'Stage'});
 await picker.waitFor();
 assert.equal(await p.locator('.hub-picker-trigger:visible').count(),1);
 await p.evaluate(()=>{window.changed=[];const s=document.querySelector('#p');s.addEventListener('input',()=>changed.push('input'));s.addEventListener('change',()=>changed.push('change'));});
 await p.getByRole('button',{name:'Submit'}).click(); assert.equal(await picker.getAttribute('aria-invalid'),'true');
 await p.locator('label').click(); assert.equal(await picker.getAttribute('aria-expanded'),'true');
 assert.equal(await p.getByRole('option',{name:'Disabled'}).getAttribute('aria-disabled'),'true');
 await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
 assert.equal(await source.inputValue(),'a');
 assert.deepEqual(await p.evaluate(()=>[...changed,new FormData(document.querySelector('form')).get('stage')]),['input','change','a']);
 await p.evaluate(()=>{const s=document.querySelector('#p');s.add(new Option('B','b'));s.value='b';});
 await p.waitForFunction(()=>document.querySelector('.hub-picker-trigger').textContent==='B');
 await picker.tap();
 await p.getByRole('option',{name:'A',exact:true}).tap();
 assert.equal(await source.inputValue(),'a');
 assert.equal(await picker.getAttribute('aria-expanded'),'false');
 await p.evaluate(()=>document.querySelector('form').reset());
 await p.waitForFunction(()=>document.querySelector('.hub-picker-trigger').textContent==='Pick');
 await p.evaluate(()=>document.querySelector('#p').disabled=true);
 await p.waitForFunction(()=>document.querySelector('.hub-picker-trigger').getAttribute('aria-disabled')==='true');
 await p.evaluate(()=>document.querySelector('#p').remove());
 await p.waitForFunction(()=>!document.querySelector('form .hub-picker-trigger'));
 for (const width of [320, 390, 600]) {
   await p.setViewportSize({width,height:740});
   for (const lang of ['ru','en','es','vi','ar','zh','hr','it','pt']) {
     await p.goto(base+'/collections/artifacts.html?lang='+lang);
     await p.locator('[data-mode=upgrade]').tap();
     const combo=p.locator('.art-plan-pair .hub-picker-trigger').first();
     await combo.tap();
     const list = p.locator('.art-plan-pair .hub-picker-list:visible');
     assert.equal(await list.count(),1,lang+': dropdown visible');
     assert.equal(await list.locator('[role=option]').count(),values.length,lang+': stages retained');
     const fit=await list.evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,w:document.documentElement.clientWidth,scroll:el.scrollHeight>el.clientHeight}));
     assert(fit.left>=0 && fit.right<=fit.w+1 && fit.scroll,lang+': dropdown fits '+width);
     if (width===390 && lang==='ru' && process.env.AOZ_PICKER_SCREENSHOT) await p.screenshot({path:process.env.AOZ_PICKER_SCREENSHOT});
   }
 }
 await p.goto(base+'/index.html');
 for (const view of ['build','titan','city','officer','plane','feedback','biolab','artifacts','decorations','island','tech','board']) {
   const exists=await p.evaluate(v=>Boolean(typeof hubScreens!=='undefined' && hubScreens[v]),view);
   assert(exists,'route: '+view);
   await p.evaluate(v=>hubShow(v),view);
   await p.waitForTimeout(180);
   const uncovered=await p.evaluate(()=>[...document.querySelectorAll('select:not([multiple]):not([data-native-picker])')].filter(s=>!s.hidden && s.size<=1 && s.getClientRects().length && getComputedStyle(s).visibility==='visible' && !s.classList.contains('hub-picker-source')).map(s=>s.id||s.outerHTML.slice(0,100)));
   assert.deepEqual(uncovered,[],view+': every visible select upgraded');
   if (view==='build') {
     await p.locator('#building + .hub-picker .hub-picker-trigger').tap();
     const chosen=p.locator('#building + .hub-picker [role=option]').nth(1);
     const expected=await chosen.textContent();
     await chosen.tap();
     assert.equal(await p.locator('#building option:checked').textContent(),expected);
   }
 if (view==='biolab' || view==='artifacts') {
     const frame = p.frameLocator(view==='biolab'?'#hubBiolab iframe':'#hub-artifacts iframe');
     await frame.locator('html').waitFor();
     if (view==='artifacts') {
       await frame.locator('[data-mode=upgrade]').tap();
       await frame.locator('.art-plan-pair .hub-picker-trigger').first().waitFor();
     }
   }
 }
 console.log('Picker browser checks passed: artifacts (27 locale/viewport cases), form parity and 12 Hub routes');
 } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
