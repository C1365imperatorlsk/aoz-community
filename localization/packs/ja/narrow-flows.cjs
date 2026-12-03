'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright-core');

const packs=fs.realpathSync(process.argv[3]);
const site=fs.realpathSync(process.argv[2]);
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(site+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:320,height:844},locale:'en-US'});
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin&&['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
    await page.addInitScript(()=>localStorage.setItem('aozHubAnalyticsConsent_v2','no'));
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const tools=page.locator('.at-navbtn').nth(1);
    const open=async name=>{
      await tools.click();
      await page.locator('.at-open:visible').filter({hasText:name}).click();
    };
    let buildingReference;
    const calculatorNumbers={};
    for(const lang of ['en','ja','ko','th']){
      const draft=lang!=='en';
      const pack=draft?JSON.parse(fs.readFileSync(path.join(packs,lang,'messages.json'))):{};
      const shell=pack['index.html']||{};
      await page.goto(origin+(draft?'/?packPreview='+lang:'/'));
      await page.evaluate(()=>localStorage.clear());
      await page.reload();
      assert.equal(await tools.textContent(),draft?shell['script3::words#3[21]']:'Catalog');
      assert.deepEqual(await page.evaluate(()=>Array.from(HubLocales.supported)),['ru','en','es','vi','ar','zh','hr','it','pt']);
      await open(draft?shell['hubCopy.build']:'Buildings');
      assert.equal(await page.locator('#heading').textContent(),draft?shell['script3::words[0]']:'City development center');
      await page.locator('#calc').click();
      const building=await page.locator('#result .line strong').allTextContents();
      const digits=values=>values.map(text=>(text.match(/\d[\d,]*(?:\.\d+)?/g)||[]).map(n=>Number(n.replaceAll(',','')))).filter(row=>row.length);
      assert(digits(building).length>2);
      if(draft)assert.deepEqual(digits(building),buildingReference);else buildingReference=digits(building);
      await page.locator('#building').selectOption('wall',{force:true});
      await page.locator('#from').selectOption('1',{force:true});
      await page.locator('#to').selectOption('3',{force:true});
      await page.locator('#calc').click();
      const wallCosts=digits(await page.locator('#result .line strong').allTextContents());
      assert(wallCosts.length>=2);
      if(draft)assert.deepEqual(wallCosts,calculatorNumbers.wall);
      else calculatorNumbers.wall=wallCosts;
      console.log(lang,'plan outputs',buildingReference.length,'wall 1–3',JSON.stringify(wallCosts));
      await open(draft?shell['hubCopy.artifacts']:'Artifacts');
      const frame=page.frameLocator('#hub-artifacts iframe');
      await frame.locator('[data-mode="sets"]').click();
      assert.equal(await frame.locator('.artset').count(),7);
      await frame.locator('[data-mode="upgrade"]').click();
      await frame.locator('.art-picker-trigger').click();
      assert.equal(await frame.locator('.art-picker-option').count(),57);
      await frame.locator('.art-picker-option').last().click();
      const names=draft?Object.values(pack['collections/artifacts.json']):[];
      const selectedText=await frame.locator('.art-picker-trigger').innerText();
      if(draft)assert(names.some(name=>selectedText.includes(name)));
      if(!draft)continue;
      await page.addScriptTag({url:origin+'/data/board09-locales.js'});
      await page.addScriptTag({url:origin+'/data/board09.js'});
      let packet;
      await page.route('**/offline-board',async route=>{
        packet=route.request().postDataJSON();
        await route.fulfill({json:{api:9,ok:true,allowed:true,role:'tester',rules_version:1,rules_accepted:false,categories:[]}});
      });
      const gate=await page.evaluate(async lang=>{
        const root=document.createElement('section');
        root.id='offline-board-view';document.body.replaceChildren(root);
        const board=AOZBoard09.install({root,language:()=>lang,config:{endpoint:location.origin+'/offline-board'},telegram:()=>({initData:'offline-fixture'}),onAvailable(){},onBackState(){}});
        if(!await board.init())throw Error('Board fixture access');
        return root.textContent;
      },lang);
      assert(gate.includes(pack['data/board09-locales.js']['messages.marketRules']));
      assert.deepEqual([packet.action,packet.lang,packet.api],['access',lang,9]);
      const board=await page.evaluate(lang=>[AOZBoard09Locales.t(lang,'role_owner'),AOZBoard09Locales.bcp47(lang),AOZBoard09Locales.t('unknown','role_owner'),AOZBoard09Locales.t('en','role_owner')],lang);
      assert.deepEqual(board,[pack['data/board09-locales.js']['messages.role_owner'],lang,board[3],board[3]]);
      if(lang==='th'){
        const copy=pack['data/board09-locales.js']['messages.marketDisclaimer'];
        const wraps=await page.evaluate(copy=>{
          const walker=document.createTreeWalker(document.querySelector('#offline-board-view'),NodeFilter.SHOW_TEXT);
          let text;while(walker.nextNode()){if(walker.currentNode.textContent.includes(copy)){text=walker.currentNode;break}}
          if(!text)throw Error('Missing Thai rules');
          const boundaries=new Set([...new Intl.Segmenter('th',{granularity:'word'}).segment(copy)].map(s=>s.index));
          const lines=[];let top=null;
          for(const g of new Intl.Segmenter('th',{granularity:'grapheme'}).segment(copy)){
            const r=document.createRange(),offset=text.textContent.indexOf(copy)+g.index;
            r.setStart(text,offset);r.setEnd(text,offset+g.segment.length);
            const rect=r.getBoundingClientRect();
            if(rect.width && rect.top!==top){lines.push({offset:g.index,boundary:boundaries.has(g.index),start:copy.slice(g.index,g.index+14)});top=rect.top;}
          }
          return lines;
        },copy);
        assert(wraps.length>1);assert(wraps.every(line=>line.boundary));console.log('Thai rules line starts',JSON.stringify(wraps));
      }
      await page.goto(origin+'/?packPreview='+lang);
      const search=page.locator('[aria-controls="aozTacticalResults"]');
      for(const key of ['aozSearchCatalog.tech[id=83886082]','aozSearchCatalog.bio[0][3]']){
        const label=pack['data/tactical-search-index.js'][key];
        await search.fill(label);
        const moduleLabel=pack['index.html'][key.includes('.tech')?'hubCopy.tech':'hubCopy.biolab'];
        const result=page.locator('#aozTacticalResults .at-result-item').filter({has:page.locator('small').filter({hasText:moduleLabel}),hasText:label}).first();
        await result.click();
        assert.equal(await page.locator('#aozTacticalResults').isVisible(),false);
        await page.locator(key.includes('.tech')?'#hubTech':'#hubBiolab').waitFor({state:'visible'});
        await page.goto(origin+'/?packPreview='+lang);
      }
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
