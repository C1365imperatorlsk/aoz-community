'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

module.exports=async function proofread(browser,origin,root){
  const issues=[];
  for(const width of [320,390,600])for(const lang of ['de','nl','fr']){
    const ctx=await browser.newContext({viewport:{width,height:800},locale:'en',reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await ctx.route('**/*',route=>{
        const req=route.request();
        return new URL(req.url()).origin===origin&&['GET','HEAD'].includes(req.method())?route.continue():route.abort();
      });
      const page=await ctx.newPage();
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const pack=JSON.parse(fs.readFileSync(path.join(root,'localization/packs',lang,'messages.json')));
      const city=pack['data/city-profile-locales.js'];
      const layout=async name=>{
        const problems=await page.evaluate(()=>{
          const limit=document.documentElement.clientWidth;
          const items=[];
          if(document.documentElement.scrollWidth>limit+1)items.push('document '+document.documentElement.scrollWidth);
          for(const el of document.querySelectorAll('button,a,label,h1,h2,h3,p,[role="option"]')){
            if(!el.checkVisibility()||!el.textContent.trim())continue;
            const box=el.getBoundingClientRect();
            if(box.width&&box.height&&(box.right>limit+2||box.left< -2||el.clientWidth&&el.scrollWidth>el.clientWidth+2&&['hidden','clip'].includes(getComputedStyle(el).overflowX)))items.push((el.id||el.className||el.tagName)+' '+el.textContent.slice(0,45));
          }
          return items;
        });
        if(problems.length)issues.push({width,lang,name,problems});
      };
      await page.goto(origin+'/?packPreview='+lang);
      const trigger=page.locator('#hubLanguageToggle');
      await trigger.focus();await page.keyboard.press('ArrowDown');
      assert(await page.locator('.hlpOption:focus').count());
      await page.keyboard.press('End');assert.equal(await page.locator('.hlpOption:focus').getAttribute('data-language'),'pt');
      await page.keyboard.press('Tab');assert(await page.locator('.hlpClose:focus').count());
      await layout('picker');
      await page.keyboard.press('Escape');assert(await trigger.evaluate(el=>el===document.activeElement));
      await layout('home');
      const search=page.locator('[aria-controls="aozTacticalResults"]');
      await search.fill('zzzzzzzzzzzz');
      assert.equal(await page.locator('.at-result-item').count(),0);
      assert((await page.locator('#aozTacticalResults').innerText()).trim());
      await layout('empty search');
      await search.fill('');
      await page.locator('.at-navbtn').nth(3).focus();await page.keyboard.press('Enter');
      await page.locator('#hubCity').getByText(city['cityImportWords.locales[1]'],{exact:true}).first().waitFor();
      await page.locator('#hubCity input[type=file][multiple]').setInputFiles(Array.from({length:9},(_,i)=>({name:i+'.png',mimeType:'image/png',buffer:Buffer.alloc(1)})));
      await page.locator('#hubCity').getByText(city['cityImportWords.locales[22]'],{exact:true}).waitFor();
      await layout('city import error');
      await page.locator("#hubCity .cpTransfer summary").click();
      await page.locator('#hubCity input[accept*="application/json"]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{')});
      await page.locator('#hubCity').getByText(city['cityProfileWords.importInvalid'],{exact:true}).waitFor();
      assert.equal(await page.locator('#hubCity').getByRole('button',{name:city['cityProfileWords.apply'],exact:true}).count(),0);
      await layout('invalid backup');
      const transfer=page.locator('#hubCity .cpTransfer');
      await transfer.getByRole('button',{name:city['cityProfileWords.showCopy'],exact:true}).click();
      const backup=await transfer.locator('textarea').inputValue();
      const before=await page.evaluate(()=>JSON.stringify(localStorage));
      await transfer.locator('input[type=file]').setInputFiles({name:'scratch.json',mimeType:'application/json',buffer:Buffer.from(backup)});
      await transfer.getByText(city['cityProfileWords.importReady'],{exact:true}).waitFor();
      await layout('replace confirmation');
      const cancel=transfer.getByRole('button',{name:city['cityProfileWords.cancel'],exact:true});
      await cancel.focus();await page.keyboard.press('Enter');
      assert.equal(await transfer.getByRole('button',{name:city['cityProfileWords.apply'],exact:true}).count(),0);
      assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before);
      await page.goto(origin+'/privacy.html?packPreview='+lang);
      await layout('privacy');
      assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
  }
  assert.deepEqual(issues,[]);
  console.log('Passed nine responsive, keyboard, empty search, import error and privacy checks.');
};
