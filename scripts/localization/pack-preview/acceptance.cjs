'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

module.exports=async function acceptance(origin,root){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aoz-persistent-'));
  let ctx;
  const errors=[];
  const zh=file=>JSON.parse(fs.readFileSync(path.join(root,'localization/drafts/zh-Hans',file+'.json')));
  const start=async()=>{
    ctx=await chromium.launchPersistentContext(dir,{executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox'],locale:'en-US',serviceWorkers:'block'});
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort());
    const page=ctx.pages()[0];
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/');
    return page;
  };
  try{
    let page=await start(),reference,techReference;
    for(const id of ['en','zh-hans','de','nl','fr','ja','ko','th','tr','pl','ms','id']){
      if(id!=='en'){
        await page.locator('#hubLanguageToggle').click();
        await Promise.all([page.waitForNavigation(),page.locator('.hlpOption[data-language="'+id+'"]').click()]);
        await ctx.close();
        page=await start();
      }
      assert.equal(page.url(),origin+'/');
      assert.equal(await page.locator('#localPackPreviewLanguage').count(),0);
      assert.equal(await page.evaluate(()=>HubLocales.available.length),20);
      if(id!=='en')assert.equal(await page.evaluate(()=>localStorage.getItem('aozHubManualLang')),id);
      assert.equal(await page.locator('#lang').inputValue(),id);
      assert.equal(await page.locator('html').getAttribute('lang'),id==='zh-hans'?'zh-Hans':id);
      const bundle=await page.evaluate(id=>JSON.parse(document.querySelector('#localPreviewCopy').textContent)[id],id);
      const label=async key=>bundle?bundle.labels[key]:page.evaluate(([id,key])=>hubCopy[id][key],[id,key]);
      const open=async key=>{
        await page.locator('.at-navbtn').nth(1).click();
        await page.locator('.at-open:visible').filter({hasText:await label(key)}).first().click();
      };
      await open('build');
      await page.locator('#building').selectOption('wall',{force:true});
      await page.locator('#from').selectOption('1',{force:true});
      await page.locator('#to').selectOption('3',{force:true});
      await page.locator('#calc').click();
      const costs=(await page.locator('#result .line strong').allTextContents()).map(v=>v.replace(/\D/g,'')).filter(Boolean);
      if(id==='en'){assert(costs.length>=2);reference=costs;}else assert.deepEqual(costs,reference,id);
      await page.locator('.at-navbtn').nth(3).click();
      await page.locator('#hubCity input[type=file][multiple]').waitFor({state:'attached'});
      if(bundle)await page.locator('#hubCity').getByText(bundle.screenshots.choose,{exact:true}).waitFor();
      if(id==='zh-hans')await page.locator('#hubCity').getByText(zh('city-profile').cityProfileWords.title,{exact:true}).first().waitFor();
      const name=bundle?bundle.surfaces.tech['83886082']:await page.evaluate(()=>aozSearchCatalog.tech[0][1][aozSearchCatalog.langs.indexOf(document.querySelector('#lang').value)]);
      await page.locator('.at-navbtn').first().click();
      await page.locator('[aria-controls="aozTacticalResults"]').fill(bundle?.surfaces.techAliases['83886082']||name);
      await page.locator('#aozTacticalResults .at-result-item').filter({hasText:name}).filter({has:page.locator('small').filter({hasText:await label('tech')})}).first().click();
      await page.locator('#hubTech .tech-profile h2').getByText(name,{exact:true}).waitFor();
      await page.locator('#hubTech .tech-fields select').nth(1).selectOption('2');
      const group=new Intl.NumberFormat(id).formatToParts(12345).find(x=>x.type==='group')?.value;
      const decimal=new Intl.NumberFormat(id).formatToParts(1.5).find(x=>x.type==='decimal')?.value;
      const techCosts=(await page.locator('#hubTech .tech-fields + div .tech-line strong').allTextContents())
        .filter(v=>/^[0-9.,\s]+$/.test(v)).map(v=>Number((group?v.split(group).join(''):v).replace(decimal||'.','.')));
      assert(techCosts.some(n=>n>0),JSON.stringify(techCosts));
      if(id==='en')techReference=techCosts;else assert.deepEqual(techCosts,techReference,id);
      await open('artifacts');
      const frame=page.frameLocator('#hub-artifacts iframe');
      await frame.locator('[data-mode="sets"]').click();
      assert(await frame.locator('.artset').count());
      if(id!=='en'){
        const artifacts=id==='zh-hans'?zh('artifacts'):await frame.locator('html').evaluate(async(el,id)=>(await fetch('./pack.'+id+'.json')).json(),id);
        const setTitles=await frame.locator('.artset > summary').allTextContents();
        assert(setTitles.length>0&&setTitles.every(title=>Object.values(artifacts.setNames).some(name=>title.startsWith(name))),id);
      }
      assert.equal(await frame.locator('html').getAttribute('lang'),id==='zh-hans'?'zh-Hans':id);
      await page.addScriptTag({url:origin+'/data/board09-locales.js'});
      await page.addScriptTag({url:origin+'/data/board09.js'});
      await page.route('**/offline-board',r=>r.fulfill({json:{api:9,ok:false,error:'forbidden'}}));
      const denied=await page.evaluate(async id=>{
        const root=document.createElement('section');
        const board=AOZBoard09.install({root,language:()=>id,config:{endpoint:location.origin+'/offline-board'},telegram:()=>({initData:'fixture'}),onAvailable(){throw Error('Unexpected access')},onBackState(){}});
        return [await board.init(),AOZBoard09Locales.t(id,'error_forbidden')];
      },id);
      assert.equal(denied[0],false);
      assert(denied[1]);if(bundle)assert.equal(denied[1],bundle.surfaces.board.error_forbidden);
      if(id==='zh-hans')assert.equal(denied[1],zh('board-ui').error_forbidden);
      assert.deepEqual(errors,[]);
      console.log(id,JSON.stringify(techCosts),'city, search detail, artifact sets, board denial passed');
    }
  }finally{if(ctx)await ctx.close();fs.rmSync(dir,{recursive:true,force:true});}
};
