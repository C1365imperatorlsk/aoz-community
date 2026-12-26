const {chromium}=require(process.env.AOZ_BOARD_TEST_PLAYWRIGHT || 'playwright');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const r=resolve(__dirname,'..');
require(r+'/data/board09-locales.js');
const t=(lang,key)=>AOZBoard09Locales.t(lang,key);
const base='http://127.0.0.1:'+Number(process.env.AOZ_BOARD_TEST_PORT || 4333);
const endpoint=base+'/functions/v1/aoz-board';
const output=process.env.AOZ_BOARD_TEST_OUTPUT;
const candidateVersion=require('node:fs').readFileSync(r+'/index.html','utf8').match(/const hubBuildVersion='([^']+)'/)[1];
const fixtureId='84ae15f9-9df8-4c12-bebd-cf809adefcc0';
const mineId='01ae15f9-9df8-4c12-bebd-cf809adefcc0';
const revision='c5ae15f9-9df8-4c12-bebd-cf809adefcc0';
const noticeId='20ae15f9-9df8-4c12-bebd-cf809adefcc0';
const reportId='30ae15f9-9df8-4c12-bebd-cf809adefcc0';
const fixturePng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADAAAAAgCAIAAADbtmxLAAAA20lEQVR42mOUMA9gGEyAiWGQgVEHDTkHsdDagosNanC2fsOtAQ4hZNdgcuntIKzWE3TTaKIedRAD/jxFMKOR6SB1Jwcy3ERMtmcko3KFu+bmvgMDH2XIYUNkONHQQZguoLqbmKiebgY+l1HXoUxUsZUkN+FXzEStMCDSTRBleBQzUTFGCKokxigm6qYPPOrRpHCpZKJ6asWqi3hBJjrkHeKDDaeDKHQNJaU5E43ChmBuwmUdeuVKn+IYE8Dr6cHdQBuo4EG2mmkwuAbZAdA0NOCuQYmyweMaBgYGAPInMswT6K1bAAAAAElFTkSuQmCC','base64');
const photos=Array.from({length:5},(_,i)=>base+'/storage/v1/object/sign/aoz-board-v09-private/'+fixtureId+'/'+revision+'/'+i+'.jpg?token=fixture');
const listed={id:fixtureId,revision_id:revision,game:'v1',category:'account_sale',world:'12',title:'Synthetic blue city',description:'An independent fixture listing with a very long paragraph for responsive layout checks.',contact:true,source_lang:'en',city_level:31,power:12345,price:37.25,currency:'VND',image_count:5,status:'published',expires_at:'2026-12-30T00:00:00Z'};
const pending={...listed,id:mineId,game:'v3',title:'Review fixture',own:true,status:'pending',image_count:0};
const checks=[];
async function test(name,run){
 try{await run();checks.push({name,status:'PASS'});console.log('PASS',name);}
 catch(error){checks.push({name,status:'FAIL',message:String(error)});console.error('FAIL',name,error.message);process.exitCode=1;}
}
(async()=>{
 if(output)await fs.mkdir(output,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
 try {
  async function pageFor(lang='en',options={}){
   const context=await browser.newContext({viewport:{width:390,height:844},locale:'en-US',reducedMotion:'reduce'});
   const packets=[],errors=[],localFailures=[],state={mine:null,read:false,translation:false,rulesAccepted:!options.requireRules};
   const categories=['global','v1','v3'].flatMap(game=>['account_buy','account_sale','rss_buy','rss_sale'].map(category=>({
      game,category,enabled:game!=='global',restricted:game==='global'
   })));
   await context.route('**/*',async route=>{
     const url=new URL(route.request().url());
     if(url.href===endpoint){
       const p=route.request().postDataJSON();packets.push(p);
       let payload={ok:true};
       if(p.action==='access')payload={ok:true,allowed:options.denied!==true,role:options.role||'tester',categories,rules_version:1,rules_accepted:state.rulesAccepted,...(options.stale?{}:{api:9})};
       else if(p.action==='accept_rules'){assert.equal(p.rules_version,1);state.rulesAccepted=true;payload={ok:true,rules_version:1,rules_accepted:true,categories};}
       else if(!state.rulesAccepted)payload={ok:false,error:'rules_required'};
       else if(p.action==='list')payload={ok:true,listings:p.cursor?[]:[options.pendingTranslation?{...listed,translation:{state:'pending'}}:listed],next:p.cursor?null:'cursor-fixture'};
       else if(p.action==='translation')payload={ok:true,translation:options.pendingTranslation?{state:'ready',title:'Тестовый город',description:'Тестовый перевод объявления.'}:{state:'disabled'}};
       else if(p.action==='mine')payload={ok:true,listings:state.mine?[state.mine]:[]};
       else if(p.action==='detail'){
         if(p.id===mineId&&!state.mine)payload={ok:false,error:'not_found'};
         else payload={ok:true,listing:p.id===mineId?state.mine:listed,
           translation:options.pendingTranslation&&p.id===fixtureId?{state:'pending'}:options.translated&&p.id===fixtureId?{state:'ready',title:'Translated blue city fixture',description:'Translated test paragraph.'}:{state:'disabled'}};
       }
       else if(p.action==='contact')payload={ok:true,username:'fixture_seller'};
       else if(p.action==='images')payload={ok:true,urls:[...photos,'https://tracking.invalid/storage/v1/object/sign/aoz-board-v09-private/track']};
       else if(p.action==='create'||p.action==='edit'){state.mine={...listed,...p.listing,id:mineId,own:true,
         status:p.action==='create'?'pending':'published',image_count:p.keep_images?(state.mine?.image_count||0):p.images.length};}
       else if(p.action==='renew')state.mine={...state.mine,status:'pending'};
       else if(p.action==='delete')state.mine=null;
       else if(p.action==='close')state.mine={...state.mine,status:'closed'};
       else if(p.action==='notifications')payload={ok:true,notifications:[{id:noticeId,kind:'approved',listing_id:fixtureId,created_at:'2026-11-29',read_at:state.read?'2026-11-30':null},{id:reportId,kind:'translation_quota',data:{threshold:85},created_at:'2026-11-29',read_at:null}]};
       else if(p.action==='read_notifications')state.read=true;
       else if(p.action==='admin')payload={ok:true,categories,members:[{telegram_id:'1234567890',role:'tester'}],pending:[pending],reports:[{id:reportId,reason:'scam',status:'open',listing:listed,note:'Synthetic report',created_at:'2026-11-29'}],stats:{published:1,pending:2,reports:1,blocked:0,media_cleanup:0,media_bytes:128}};
       else if(p.action==='translation_settings'){
         if(typeof p.enabled==='boolean')state.translation=p.enabled;
         payload={ok:true,enabled:state.translation,month:'2026-11-01',used:1700000,quota:2000000,remaining:200000,alerts:[70,85]};
       }
       return route.fulfill({status:payload.ok?200:404,json:payload});
     }
     if(url.origin===base&&url.pathname.startsWith('/storage/'))return route.fulfill({status:200,contentType:'image/png',body:fixturePng});
     if(url.origin===base)return route.continue();
     if(url.hostname==='telegram.org')return route.fulfill({status:200,contentType:'application/javascript',body:''});
     if(url.pathname.endsWith('/aoz-board'))return route.fulfill({status:200,json:{ok:true,allowed:options.legacy===true}});
     return route.fulfill({status:200,json:{ok:false}});
   });
   await context.addInitScript(({lang,endpoint,options,fixtureId})=>{
      localStorage.setItem('aozHubManualLang',lang);
      localStorage.setItem('aozHub.whatsNew.1.3.888','1');
      Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true});
      window.fixtureLinks=[];window.fixtureCopied=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.fixtureCopied.push(text)},configurable:true});
      window.Telegram={WebApp:{initData:'synthetic-test-only',initDataUnsafe:{user:{username:'fixture_seller',language_code:lang},
       ...(options.deep?{start_param:'board_'+fixtureId}:options.legacy?{start_param:'boardpilot'}:{})},openTelegramLink:url=>window.fixtureLinks.push(url)}};
      if(!options.unconfigured)window.AOZ_BOARD09_CONFIG={endpoint,launchUrl:'https://t.me/example_qa_bot'};
   },{lang,endpoint,options,fixtureId});
   const page=await context.newPage();page.setDefaultTimeout(6000);
   page.on('pageerror',error=>errors.push(error.message));
   page.on('response',response=>{if(response.url().startsWith(base)&&response.status()>=400&&!response.url().includes('functions/'))localFailures.push(response.url());});
   await page.goto(base);
   return {page,context,packets,errors,localFailures,state};
  }
  const click=(page,key,lang='en',scope='#hubBoard09')=>page.locator(scope).getByRole('button',{name:t(lang,key),exact:true}).first().click();
  const open=(page)=>page.locator('#board09Open').click();
  for(const lang of AOZBoard09Locales.languages)await test('localized responsive flow '+lang,async()=>{
    const f=await pageFor(lang);
    try{
      const {page}=f;
      await open(page);
      const board=page.locator('#hubBoard09');
      await board.locator('.b9-card').first().waitFor();
      assert.equal(await board.locator('h2').textContent(),t(lang,'title'));
      assert.equal(await board.getAttribute('dir'),lang==='ar'?'rtl':'ltr');
      assert.equal(await board.getAttribute('lang'),lang==='zh'?'zh-Hant':lang==='zh-hans'?'zh-Hans':lang==='pt'?'pt-BR':lang);
      for(const width of [320,360,375,390,412,430,480,600]){
        await page.setViewportSize({width,height:844});
        const layout=await board.evaluate(root=>({viewport:document.documentElement.clientWidth,page:document.documentElement.scrollWidth,board:root.scrollWidth,visible:root.clientWidth}));
        assert.ok(layout.page<=layout.viewport+1,JSON.stringify({lang,width,...layout}));
        assert.ok(layout.board<=layout.visible+1,JSON.stringify({lang,width,...layout}));
      }
      await page.setViewportSize({width:390,height:844});
      if(output)await page.screenshot({path:output+'/feed-'+lang+'.png',animations:'disabled'});
      await click(page,'detail',lang);
      await board.getByText(t(lang,'translationUnavailable'),{exact:true}).waitFor();
      await board.getByText(listed.title,{exact:true}).waitFor();
      await click(page,'showPhotos',lang);
      await board.locator('.b9-photos img').nth(4).waitFor();
      assert.equal(await board.locator('.b9-photos img').count(),5);
      await page.waitForFunction(()=>[...document.querySelectorAll('#hubBoard09 .b9-photos img')].every(image=>image.complete&&image.naturalWidth>0));
      if(output)await page.screenshot({path:output+'/detail-'+lang+'.png',animations:'disabled'});
      assert.deepEqual(f.errors,[]);assert.deepEqual(f.localFailures,[]);
      assert.equal(f.packets.find(p=>p.action==='detail').lang,lang);
    }finally{await f.context.close();}
  });
  await test('Portuguese rules gate requires acceptance before opening feed',async()=>{
    const f=await pageFor('pt',{requireRules:true});
    try{
      await open(f.page);
      await f.page.locator('.b9-rules-gate').waitFor();
      assert.ok(!f.packets.some(p=>p.action==='list'));
      await click(f.page,'rulesAgree','pt');
      await f.page.locator('#hubBoard09 .b9-card').first().waitFor();
      assert.ok(f.packets.some(p=>p.action==='accept_rules'&&p.rules_version===1&&p.lang==='pt'));
      assert.deepEqual(f.errors,[]);
    }finally{await f.context.close();}
  });
  await test('Russian feed and detail automatically receive translated English fixture',async()=>{
    const f=await pageFor('ru',{pendingTranslation:true});
    try{
      const {page,packets}=f;await open(page);
      const card=page.locator('#hubBoard09 .b9-card').first();
      await card.getByText(t('ru','translationPending'),{exact:true}).waitFor();
      await card.getByText('Тестовый город',{exact:true}).waitFor({timeout:10000});
      assert.ok(packets.some(p=>p.action==='translation'&&p.lang==='ru'&&p.id===fixtureId));
      await click(page,'detail','ru');
      await page.locator('#hubBoard09').getByText('Тестовый город',{exact:true}).waitFor({timeout:10000});
      await click(page,'viewOriginal','ru');
      await page.locator('#hubBoard09').getByText(listed.title,{exact:true}).waitFor();
      assert.deepEqual(f.errors,[]);
    }finally{await f.context.close();}
  });
  await test('seller creates five photos, edits and deletes',async()=>{
    const f=await pageFor();
    try{
      const {page,packets}=f;
      await open(page);await click(page,'mine');await click(page,'newListing');
      await page.locator('#b9-listing-game').selectOption('v3');await page.locator('#b9-listing-trade_side').selectOption('sell');await page.locator('#b9-listing-trade_subject').selectOption('account');
      await page.locator('#b9-listing-world').fill('21');await page.locator('#b9-listing-title').fill('Synthetic sale');
      await page.locator('#b9-listing-description').fill('A safe sample for the form.');
      await page.locator('#b9-listing-contact').check();
      const images=Array.from({length:5},(_,i)=>({name:'fixture-'+i+'.png',mimeType:'image/png',buffer:fixturePng}));
      for(const [index,image] of images.entries()){
        const chooserPromise=page.waitForEvent('filechooser');
        await click(page,'addPhoto');
        const chooser=await chooserPromise;
        await chooser.setFiles(image);
        await page.locator('.b9-photos figure').nth(index).waitFor();
        assert.equal(await page.locator('.b9-photos figure').count(),index+1);
      }
      assert.equal(await page.locator('#hubBoard09').getByRole('button',{name:t('en','addPhoto'),exact:true}).isDisabled(),true);
      await page.locator('.b9-photos figure').first().getByRole('button',{name:t('en','cropPhoto'),exact:true}).click();
      await page.locator('.b9-crop').waitFor();
      await page.locator('.b9-crop [data-crop-mode="e"]').press('ArrowLeft');
      await page.locator('.b9-crop').getByRole('button',{name:t('en','cropApply'),exact:true}).click();
      await page.locator('.b9-crop').waitFor({state:'detached'});
      assert.equal(await page.locator('.b9-photos figure').count(),5);
      await click(page,'submit');
      await page.locator('.b9-card').first().waitFor();
      const submission=packets.find(p=>p.action==='create');
      assert.equal(submission.listing.contact,true);assert.equal(submission.images.length,5);
      assert.ok(submission.images.every(x=>typeof x==='string'&&x.startsWith('/9j/')));
      assert.equal(submission.listing.game,'v3');assert.ok(submission.request_id);
      await click(page,'detail');await click(page,'edit');await page.locator('#b9-listing-title').fill('Edited synthetic sale');
      await click(page,'save');
      await page.getByText('Edited synthetic sale',{exact:true}).waitFor();
      assert.equal(packets.find(p=>p.action==='edit').keep_images,true);
      await click(page,'detail');await click(page,'renew');await click(page,'confirm');
      await page.locator('.b9-card').first().waitFor();assert.ok(packets.some(p=>p.action==='renew'&&p.id===mineId));
      await click(page,'detail');await click(page,'delete');await click(page,'confirm');
      await page.getByText(t('en','emptyMine'),{exact:true}).waitFor();
      assert.ok(packets.some(p=>p.action==='delete'&&p.id===mineId));
      assert.deepEqual(f.errors,[]);
    }finally{await f.context.close();}
  });
  await test('buyer filters, views translation, contacts, shares and reports from deep link',async()=>{
    const f=await pageFor('en',{deep:true,translated:true});
    try{
      const {page,packets}=f;
      await page.getByText('Translated blue city fixture',{exact:true}).waitFor();
      await click(page,'viewOriginal');await page.getByText(listed.title,{exact:true}).waitFor();
      await click(page,'contact');await click(page,'confirm');await page.waitForFunction(()=>window.fixtureLinks.length>0);assert.deepEqual(await page.evaluate(()=>window.fixtureLinks),['https://t.me/fixture_seller']);
      await click(page,'share');await page.waitForFunction(()=>window.fixtureLinks.length===2);
      const shared=new URL(await page.evaluate(()=>window.fixtureLinks.at(-1)));
      assert.equal(shared.origin+shared.pathname,'https://t.me/share/url');
      assert.equal(shared.searchParams.get('url'),'https://t.me/example_qa_bot?startapp=board_'+fixtureId);
      const sharedText=shared.searchParams.get('text');
      assert.match(sharedText,/Synthetic blue city/);assert.match(sharedText,/World or server: 12/);
      assert.match(sharedText,/City level: 31/);assert.match(sharedText,/Price:/);assert.match(sharedText,/AOZ Community Hub/);
      assert.doesNotMatch(sharedText,/fixture_seller|An independent fixture listing/);
      assert.deepEqual(await page.evaluate(()=>window.fixtureCopied),[]);
      await click(page,'report');await page.locator('#b9-report-reason').selectOption('scam');await page.locator('#b9-report-note').fill('A test report.');
      await click(page,'report');await page.getByText(t('en','reportSent'),{exact:true}).waitFor();
      assert.ok(packets.some(p=>p.action==='report'&&p.reason==='scam'));
      const listResponse = predicate => page.waitForResponse(response => {
        const request=response.request();
        if(request.url()!==endpoint||request.method()!=='POST')return false;
        const payload=request.postDataJSON();
        return payload.action==='list'&&predicate(payload);
      });
      const initialResponse=listResponse(p=>!p.q&&!p.cursor);
      await click(page,'feed');
      assert.equal((await initialResponse).status(),200);
      await page.locator('#hubBoard09 .b9-card').first().waitFor();
      await page.locator('#b9-query').fill('Synthetic');
      const searchResponse=listResponse(p=>p.q==='Synthetic'&&!p.cursor);
      await click(page,'apply');
      assert.equal((await searchResponse).status(),200);
      await page.locator('#hubBoard09 .b9-card').first().waitFor();
      assert.equal(await page.locator('#b9-query').inputValue(),'Synthetic');
      assert.ok(packets.some(p=>p.action==='list'&&p.q==='Synthetic'));
      const moreResponse=listResponse(p=>p.cursor==='cursor-fixture'&&p.q==='Synthetic');
      await click(page,'more');
      assert.equal((await moreResponse).status(),200);
      assert.ok(packets.some(p=>p.action==='list'&&p.cursor==='cursor-fixture'&&p.q==='Synthetic'));
      assert.deepEqual(f.errors,[]);
    }finally{await f.context.close();}
  });
  await test('owner moderation, notices, reports, member role, category, usage controls',async()=>{
    const f=await pageFor('en',{role:'owner'});
    try{
      const {page,packets}=f;await open(page);
      await click(page,'admin');await click(page,'detail');await page.locator('#b9-reject-reason').waitFor();
      await click(page,'approve');await page.getByText(t('en','saved'),{exact:true}).waitFor();
      assert.ok(packets.some(p=>p.action==='moderate'&&p.decision==='approve'&&p.revision_id===revision));
      await click(page,'adminReports');await click(page,'resolve');await page.getByText(t('en','saved'),{exact:true}).waitFor();
      assert.ok(packets.some(p=>p.action==='resolve_report'&&p.report_id===reportId));
      await click(page,'adminUsers');await page.locator('#b9-user-id').fill('987654321');await click(page,'save');await click(page,'confirm');
      await page.getByText(t('en','saved'),{exact:true}).waitFor();
      assert.ok(packets.some(p=>p.action==='set_user'&&p.role==='blocked'));
      await click(page,'adminCategories');await page.locator('#hubBoard09').getByRole('button',{name:t('en','disableCategory'),exact:true}).first().click();await page.getByText(t('en','saved'),{exact:true}).waitFor();
      assert.ok(packets.some(p=>p.action==='set_category'&&p.enabled===false));
      await click(page,'adminTranslation');await click(page,'translationOn');
      await page.getByText(t('en','translationSaved'),{exact:true}).waitFor();
      assert.ok(packets.some(p=>p.action==='translation_settings'&&p.enabled===true));
      await click(page,'adminStats');await page.getByText(t('en','statsPublished'),{exact:true}).waitFor();
      await click(page,'notifications');await click(page,'markRead');
      await page.waitForFunction(()=>document.querySelector('.b9-notice')?.dataset.unread==='false');
      assert.ok(packets.some(p=>p.action==='read_notifications'&&p.id===noticeId));
      assert.deepEqual(f.errors,[]);
    }finally{await f.context.close();}
  });
  for(const options of [{denied:true},{stale:true},{unconfigured:true}])await test('closed interface '+Object.keys(options)[0],async()=>{
    const f=await pageFor('en',options);
    try{await f.page.locator('.at-nav').waitFor();assert.equal(await f.page.locator('#board09Open').isVisible(),false);
      assert.equal(await f.page.locator('#hubBoard09').isVisible(),false);assert.deepEqual(f.errors,[]);
    }finally{await f.context.close();}
  });
  await test('existing private pilot route and stable version are preserved',async()=>{
    const f=await pageFor('en',{legacy:true,unconfigured:true});
    try{
      const {page}=f;await page.locator('#hubBoard').waitFor();assert.equal(await page.locator('#boardOpen').isVisible(),false);
      assert((await page.locator('#foot').textContent()).includes(candidateVersion));assert.deepEqual(f.errors,[]);
    }finally{await f.context.close();}
  });
 }finally{await browser.close();}
 if(output)await fs.writeFile(output+'/browser-board09.json',JSON.stringify({checks,scope:'Chromium against actual host and board UI; API fixtures only; All supported locale/width combinations.'},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
