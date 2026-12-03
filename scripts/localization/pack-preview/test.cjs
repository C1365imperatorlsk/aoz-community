'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright-core');

const root=path.resolve(__dirname,'../../..');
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
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin&&['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    if(process.argv[3]==='--acceptance'){await require('./acceptance.cjs')(origin,root);return;}
    if(process.argv[3]==='--all-candidate'){
      const ids=['ru','en','es','vi','ar','zh','hr','it','pt','zh-hans','de','nl','fr','ja','ko','th','tr','pl','ms','id'];
      await page.goto(origin+'/?packPreview=ru');
      const selector=page.locator('#localPackPreviewLanguage');
      assert.deepEqual(await selector.locator('option').evaluateAll(options=>options.map(x=>x.value)),ids);
      let traditional;
      for(const id of ids){
        if(id!=='ru')await Promise.all([page.waitForURL('**/?packPreview='+id),selector.selectOption(id)]);
        assert.equal(await selector.inputValue(),id);
        const tag=id==='zh'?'zh-Hant':id==='zh-hans'?'zh-Hans':id;
        assert.equal(await page.locator('html').getAttribute('lang'),tag,id);
        assert.deepEqual(await page.evaluate(()=>HubLocales.all.filter(x=>x.released).map(x=>x.id)),ids.slice(0,9));
        const legal=await page.locator('#legal0 h2').textContent();
        assert(legal.trim(),id);
        if(ids.indexOf(id)>=10){
          const expected=await page.evaluate(id=>JSON.parse(document.getElementById('localPreviewCopy').textContent)[id].surfaces.legal[0],id);
          assert.equal(legal,expected,id);
          if(['tr','pl','ms','id'].includes(id)){
            const check=await page.locator('#fbForm #fbDescription').evaluate(field=>{
              field.value='';field.checkValidity();
              const empty=field.validationMessage;
              field.value='fixture';field.dispatchEvent(new Event('input'));
              return [empty,field.validity.valid];
            });
            const copy=JSON.parse(fs.readFileSync(path.join(root,'localization/preview-inputs',id,'mobile-validation.json')));
            assert.deepEqual(check,[copy['index.html']['#fbForm #fbDescription@validity.valueMissing'],true]);
          }
        }else{
          assert.equal(await page.locator('#lang').inputValue(),id,id);
          if(id==='zh')traditional=legal;
          if(id==='zh-hans')assert.notEqual(legal,traditional);
        }
      }
      const fallback=await browser.newPage({locale:'fi-FI',serviceWorkers:'block'});
      await fallback.route('**/*',route=>new URL(route.request().url()).origin===origin&&route.request().method()==='GET'?route.continue():route.abort());
      await fallback.goto(origin+'/');
      assert.equal(await fallback.locator('#lang').inputValue(),'en');
      assert.equal(await fallback.locator('#localPackPreviewLanguage').count(),0);
      assert.deepEqual(await fallback.evaluate(()=>Array.from(HubLocales.supported)),ids.slice(0,9));
      assert.deepEqual(errors,[]);
      await fallback.close();
      console.log('Verified all 20 selections from one generated index, zh script distinction, nine release flags and clean English fallback.');
      return;
    }
    if(process.argv[3]==='--proofread'){
      await require('./proofread.cjs')(browser,origin,root);
      return;
    }
    if(process.argv.length>3){
      const ids=process.argv.slice(3);
      for(const id of ids){
        await page.goto(origin+'/?packPreview='+id);
        assert.equal(await page.locator('#localPackPreviewLanguage').inputValue(),id);
        assert.deepEqual(await page.locator('#localPackPreviewLanguage option').evaluateAll(opts=>opts.map(x=>x.value)),ids);
        const selected=await page.evaluate(id=>JSON.parse(document.getElementById('localPreviewCopy').textContent)[id],id);
        assert.equal(await page.locator('#legal0 h2').textContent(),selected.surfaces.legal[0]);
        assert.equal(await page.evaluate(id=>HubLocales.supported.includes(id),id),false);
        await page.goto(origin+'/privacy.html?packPreview='+id);
        assert.equal(await page.locator('html').getAttribute('lang'),id);
      }
      assert.deepEqual(errors,[]);
      console.log('Passed isolated preview pages for '+ids.join(', '));
      return;
    }
    const tools=page.locator('.at-navbtn').nth(1);
    const open=async name=>{
      await tools.click();
      await page.locator('.at-open:visible').filter({hasText:name}).click();
    };
    let reference,buildingReference,technologyReference;
    const calculatorNumbers={};
    for(const lang of ['en','de','nl','fr']){
      const draft=lang!=='en';
      const pack=draft?JSON.parse(fs.readFileSync(path.join(root,'localization/packs',lang,'messages.json'))):{};
      const shell=pack['index.html']||{};
      if(lang==='nl'||lang==='fr'){
        await Promise.all([page.waitForURL('**/?packPreview='+lang),page.locator('#localPackPreviewLanguage').selectOption(lang)]);
      }else await page.goto(origin+(draft?'/?packPreview='+lang:'/'));
      assert.equal(await tools.textContent(),draft?shell['script3::words#3[21]']:'Catalog');
      assert.deepEqual(await page.evaluate(()=>Array.from(HubLocales.supported)),['ru','en','es','vi','ar','zh','hr','it','pt']);
      await open(draft?shell['hubCopy.build']:'Buildings');
      assert.equal(await page.locator('#heading').textContent(),draft?shell['script3::words[0]']:'City development center');
      await page.locator('#calc').click();
      const building=await page.locator('#result .line strong').allTextContents();
      const digits=values=>values.map(s=>s.match(/\d+/g)?.join('')||'').filter(Boolean);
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
      await open(draft?shell['hubCopy.tech']:'Technology');
      const tech=page.locator('#hubTech');
      await tech.locator('.tech-card').first().click();
      const target=tech.locator('.tech-fields select').nth(1);
      await target.selectOption('2');
      const cost=await tech.locator('.tech-fields + div .tech-line strong').allTextContents();
      const locale=lang;
      const format=new Intl.NumberFormat(locale);
      const groupSep=format.formatToParts(12345).find(p=>p.type==='group')?.value;
      const numberOnly=cost.filter(v=>/^[\d.,\s]+$/.test(v)).map(v=>Number(v.split(groupSep).join('').replace(',','.')));
      assert(numberOnly.length>=2);
      if(draft)assert.deepEqual(numberOnly,technologyReference);else technologyReference=numberOnly;
      assert.equal(await tech.locator('.tech-hero h2').textContent(),draft?pack['data/technology-locales.js']['techWords.title']:'Technologies');
      const compare=async(key,selector)=>{
        const values=digits(await page.locator(selector).allTextContents());
        assert(values.length,key+' must render numeric results');
        if(draft)assert.deepEqual(values,calculatorNumbers[key],key);
        else calculatorNumbers[key]=values;
      };
      await open(draft?shell['hubCopy.plane']:'Warplanes');
      const plane=page.locator('#hubPlane');
      await plane.locator('.epAction').first().click();
      await plane.locator('select').nth(1).selectOption('4');
      await compare('plane','#hubPlane .line strong');
      if(draft)assert.equal(await plane.locator('.epAction').first().textContent(),shell['script3::words#2[0]']);
      for(let i=1;i<6;i++)await plane.locator('.epAction').nth(i).click();

      await open(draft?shell['hubCopy.officer']:'Officers');
      const officer=page.locator('#hubOfficer');
      if(draft)assert.equal(await officer.locator('.oh-head h2').textContent(),pack['data/officer-planner.js']['officerWords[0]']);
      await officer.locator('.oh-card').first().click();
      await officer.locator('.oh-tile').first().click();
      await compare('officer','#hubOfficer .line strong');

      await open(draft?shell['hubCopy.island']:'Island');
      const island=page.locator('#hubIsland');
      if(draft)assert.equal(await island.locator('.is-hero h2').textContent(),pack['data/island-ui.js']['IslandUI.words.title']);
      await island.locator('.is-tile').first().click();
      await island.locator('.is-card').first().click();
      await island.locator('.is-field select').nth(1).selectOption('2');
      await compare('island','#hubIsland .is-line strong');

      await open(draft?shell['hubCopy.titan']:'Titans');
      await page.locator('#tModeTabs .tModeTab').first().click();
      await page.locator('#tTo').selectOption('4',{force:true});
      await page.locator('#tCalc').click();
      await compare('titan','#tResult .line strong');
      if(draft)assert.equal(await page.locator('#tvHero h2').textContent(),shell['script3::tvWords[0]']);
      for(let i=1;i<6;i++){
        await page.locator('#tModeTabs .tModeTab').nth(i).click();
        const display=await page.locator('#hubTitan').innerText();assert(!display.includes('undefined'),lang+' '+i+' '+display.slice(Math.max(0,display.indexOf('undefined')-100),display.indexOf('undefined')+70));
      }
      if(draft){
        await page.locator('.at-navbtn').nth(3).click();
        const labels=pack['data/city-profile-locales.js'];
        await page.locator('#hubCity').getByText(labels['cityProfileWords.title'],{exact:true}).first().waitFor();
        await page.locator('#hubCity').getByText(labels['cityImportWords.locales[1]'],{exact:true}).first().waitFor();
      }
      for(const [key,en,selector,file] of [
        ['biolab','Biochemical Lab','#hubBiolab','biolab-preview.html'],
        ['artifacts','Artifacts','#hub-artifacts','collections/artifacts-locales.mjs'],
        ['decorations','City decorations','#hub-decorations','decorations/locales.mjs']
      ]){
        await open(draft?shell['hubCopy.'+key]:en);
        const iframe=page.frameLocator(selector+' iframe');
        const heading=iframe.locator(key==='biolab'?'#title':'h1');
        const titleKey={biolab:'D.ui.title',artifacts:'words.title',decorations:'labels.title'}[key];
        const expected=draft?pack[file][titleKey]:en;
        await heading.getByText(expected,{exact:true}).waitFor({state:'attached'});
        assert.equal(await iframe.locator('html').getAttribute('lang'),lang);
        if(key==='biolab'){
          const buttons=iframe.locator('#tabs button');
          assert.equal(await buttons.count(),9);
          for(let i=0;i<9;i++)await buttons.nth(i).click();
        }else if(key==='artifacts'){
          await iframe.locator('[data-mode="sets"]').click();
          assert(await iframe.locator('.artset').count()>0);
          await iframe.locator('[data-mode="upgrade"]').click();
          await iframe.locator('.art-picker-trigger').click();
          assert(await iframe.locator('.art-picker-option').count()>20);
        }else{
          await iframe.locator('#to').fill('2');
          const amounts=await iframe.locator('.result .money dd').allTextContents();
          assert(amounts.length>=2);
          const values=amounts.map(s=>Number(s.replace(/\s/g,'').replace('%','').replace(',','.')));
          assert(values.every(Number.isFinite));
          if(!draft)reference=values;
          else assert.deepEqual(values,reference);
        }
      }
      await page.evaluate(()=>localStorage.clear());
    }
    for(const lang of ['de','nl','fr']){
      const pack=JSON.parse(fs.readFileSync(path.join(root,'localization/packs',lang,'messages.json')));
      await page.goto(origin+'/?packPreview='+lang);
      await page.locator('#hubHome [data-screen="install"]').click();
      for(const [selector,anchor] of [['#asTitle','asWords[0]'],['#afTitle','afWords[0]'],['#auTitle','auWords[0]'],['#iosTitle','iosGuide.title'],['#androidTitle','androidGuide[0]']]){
        assert.equal(await page.locator(selector).textContent(),pack['index.html']['script3::'+anchor]);
      }
      await page.locator('#hubLanguageToggle').click();
      assert.equal(await page.locator('#hubLanguageTitle').textContent(),pack['data/language-picker.js']['HubLanguagePicker.words.title']);
      await page.keyboard.press('Escape');
      await page.goto(origin+'/?packPreview='+lang);
      assert.equal(await page.locator('#legal0 h2').textContent(),pack['index.html']['script3::legal[0]']);
      assert.equal(await page.locator('#hubEditor [data-ed="2"]').first().textContent(),pack['data/message-editor.js']['installMessageEditor.locale[2]']);
      await page.addScriptTag({url:origin+'/data/board09-locales.js'});
      await page.addScriptTag({url:origin+'/data/board09.js'});
      let packet;
      await page.route('**/offline-board',async route=>{
        packet=route.request().postDataJSON();
        await route.fulfill({json:{api:9,ok:true,allowed:true,role:'tester',rules_version:1,rules_accepted:false,categories:[]}});
      });
      const gate=await page.evaluate(async lang=>{
        const root=document.createElement('section');
        const board=AOZBoard09.install({root,language:()=>lang,config:{endpoint:location.origin+'/offline-board'},telegram:()=>({initData:'offline-fixture'}),onAvailable(){},onBackState(){}});
        if(!await board.init())throw Error('Board fixture access');
        return root.textContent;
      },lang);
      assert(gate.includes(pack['data/board09-locales.js']['messages.marketRules']));
      assert.deepEqual([packet.action,packet.lang,packet.api],['access',lang,9]);
      const board=await page.evaluate(lang=>[AOZBoard09Locales.t(lang,'role_owner'),AOZBoard09Locales.bcp47(lang),AOZBoard09Locales.t('unknown','role_owner'),AOZBoard09Locales.t('en','role_owner')],lang);
      assert.deepEqual(board,[pack['data/board09-locales.js']['messages.role_owner'],lang,board[3],board[3]]);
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
      await page.goto(origin+'/privacy.html?packPreview='+lang);
      assert.equal(await page.locator('#privacy').textContent(),pack['privacy.html']['script1::data[0]']);
      assert.equal(await page.locator('#language').getAttribute('aria-label'),pack['privacy.html']['#language@aria-label']);
    }
    await page.goto(origin+'/?packPreview=unknown');
    const toggle=page.locator('#hubLanguageToggle');
    for(const lang of ['ru','es','vi','ar','zh','hr','it','pt','en']){
      await toggle.click();
      const choice=page.locator('.hlpOption[data-language="'+lang+'"]');
      await choice.click();
      assert.equal(await page.evaluate(()=>localStorage.getItem('aozHubManualLang')),lang);
      assert.equal(await page.locator('#lang').inputValue(),lang);
    }
    for(const [file,picker,heading,group,anchor] of [
      ['technology-preview.html','#language','.tech-hero h2','data/technology-locales.js','techWords.title'],
      ['island-preview.html','#locale','.is-hero h2','data/island-ui.js','IslandUI.words.title']
    ]){
      await page.goto(origin+'/'+file+'?packPreview=de');
      for(const lang of ['de','nl','fr','en']){
        await page.locator(picker).selectOption(lang);
        assert.equal(await page.locator('html').getAttribute('lang'),lang);
        const title=lang==='en'?(picker==='#locale'?'Island':'Technologies'):
          JSON.parse(fs.readFileSync(path.join(root,'localization/packs',lang,'messages.json')))[group][anchor];
        assert.equal(await page.locator(heading).textContent(),title);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Passed Hub navigation, preview language switching, standalone technology and island pages, and numeric comparisons for building, technology, plane, officer, island, titan and decorations.');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
