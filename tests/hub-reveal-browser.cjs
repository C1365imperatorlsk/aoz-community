'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base='https://aoz.test',root=path.resolve(__dirname,'..');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const p=await b.newPage({viewport:{width:Number(process.env.AOZ_REVEAL_WIDTH)||390,height:660},isMobile:true,hasTouch:true,reducedMotion:process.env.AOZ_REVEAL_SMOOTH?'no-preference':'reduce'});
 p.setDefaultTimeout(5000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!==base)return route.abort();
  const f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:''});
  return route.fulfill({path:f});
 });
 await p.addInitScript(()=>localStorage.setItem('aozHubManualLang','ru'));
 await p.goto(base);
 await p.evaluate(()=>{window.aozFinishSplash?.();hubShow('officer');});
 await p.locator('#aozSplash').waitFor({state:'hidden'});
 const nav=p.locator('.at-nav');
 async function align(control,targetY){
  const box=await control.boundingBox();assert(box);
  await p.evaluate(y=>window.scrollBy(0,y),Math.ceil(box.y-targetY));
 }
 async function tapWithoutScrolling(control){
  const box=await control.boundingBox(), footer=await nav.boundingBox();
  assert(box && footer && box.y>=0 && box.y+box.height/2<footer.y,'Control must already be tappable above footer');
  await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
 }
 const before=()=>p.evaluate(()=>window.scrollY);
 const frameTick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
 const firstVisible=async (block,visibleHeight)=>{
  const box=await block.boundingBox(),footer=await nav.boundingBox();
  assert(box&&box.y>=0&&box.y+Math.min(box.height,visibleHeight)<=footer.y-3,`Opened content still obscured: ${JSON.stringify({box,footer})}`);
 };
 const officer=p.locator('#hubOfficer');
 await officer.locator('.oh-card').filter({hasText:'Tifa'}).tap();
 await officer.locator('.oh-tile').nth(1).tap();
 const skill=officer.getByRole('combobox',{name:'Навык',exact:true});
 await skill.waitFor();
 const foot=(await nav.boundingBox()).y;
 await align(skill,foot-47);
 const start=await before();
 await tapWithoutScrolling(skill);
 await frameTick();
 assert.equal(await before(),start,'Overlay should not scroll the page');
 await firstVisible(officer.getByRole('listbox'),125);
 const options=officer.getByRole('listbox').getByRole('option');
 assert((await officer.getByRole('listbox').boundingBox()).y<(await skill.boundingBox()).y,'Near bottom, overlay opens upward');
 assert(await options.count()>5);
 const chosen=await options.first().textContent();
 await options.first().tap();
 assert.equal(await skill.textContent(),chosen);
 await align(skill,120);
 const visibleStart=await before();
 await tapWithoutScrolling(skill);
 await frameTick();
 assert.equal(await before(),visibleStart,'Already visible dropdown must not move page');
 await tapWithoutScrolling(skill);
 await frameTick();
 assert.equal(await before(),visibleStart,'Closing must not move page');

 await p.evaluate(()=>hubShow('artifacts'));
 const f=p.frameLocator('#hub-artifacts iframe');
 await f.locator('button[data-mode="sets"]').tap();
 const set=f.locator('.artset').nth(2), sum=set.locator(':scope > summary');
 // Artifacts scrolls within its frame, above the Hub navigation.
 const bar=f.locator('.art-bar');
 const hostStart=await before(),toolbar=await bar.boundingBox();
 const artifactStart=await sum.evaluate((el,y)=>{
  const view=el.ownerDocument.defaultView;
  view.scrollBy({top:Math.ceil(el.getBoundingClientRect().top-y),behavior:'instant'});
  return view.scrollY;
 },foot-43);
 await tapWithoutScrolling(sum);
 await p.waitForFunction(y=>document.querySelector('#hub-artifacts iframe').contentWindow.scrollY>y,artifactStart);
 if(process.env.AOZ_REVEAL_SMOOTH)await p.waitForTimeout(500);
 assert.equal(await set.getAttribute('open'),'');
 assert.equal(await before(),hostStart,'Opening a set must not move the Hub');
 assert.equal((await bar.boundingBox()).y,toolbar.y,'Toolbar must stay pinned');
 assert(await bar.evaluate(el=>getComputedStyle(el).position==='sticky'&&getComputedStyle(el).transform==='none'));
 assert((await sum.boundingBox()).y>=toolbar.y+toolbar.height,'Set must remain below the pinned toolbar');
 await firstVisible(set.locator('.art-set-description'),28);
 assert.equal(await set.locator('[data-effect="50462950"] [data-stars="10"] dd').innerText(),'×12');


 await p.evaluate(()=>hubShow('biolab'));
 const bio=p.frameLocator('#hubBiolab iframe');
 await bio.locator('.portrait').nth(1).tap();
 await bio.locator('button[data-tab=potential]').tap();
 const branch=bio.locator('.branch').filter({hasText:'Атака против дальней дистанции'}).first();
 const level=branch.locator('.hub-picker-trigger').last();
 await level.waitFor();
 const next=branch.locator('.line,.total').first();
 await bio.locator('#maxAll').tap();
 await align(level,180);
 const oldY=await before(), oldText=await next.boundingBox();
 await tapWithoutScrolling(level);
 await frameTick();
 const list=branch.getByRole('listbox');
 await firstVisible(list,100);
 assert((await list.boundingBox()).y>(await level.boundingBox()).y,'Biolab opens down when there is room');
 assert.equal(await before(),oldY,'Biolab overlay does not scroll the parent');
 assert.deepEqual(await next.boundingBox(),oldText,'Biolab calculations keep their position');
 await list.getByRole('option',{name:'50',exact:true}).tap();
 assert.equal(await level.textContent(),'50');
 for (const [route,toggle,menu] of [
  ['allianceBuildings','.aoz-alliance-level-toggle','.aoz-alliance-options'],
  ['militaryRanks','.ranks-choose','.ranks-grid']
 ]) {
  await p.evaluate(k=>{hubShow(k);window.scrollTo(0,0)},route);
  const control=p.locator(toggle).first(), panel=p.locator(menu).first();
  await control.waitFor();
  await align(control,(await nav.boundingBox()).y-42);
  const prev=await before(), docHeight=await p.evaluate(()=>document.documentElement.scrollHeight);
  await tapWithoutScrolling(control);
  await panel.waitFor();
  await firstVisible(panel,38);
  assert.equal(await before(),prev,route+': page must not scroll');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollHeight),docHeight,route+': list must not resize document');
  assert(await panel.evaluate(el=>{
   const rect=el.getBoundingClientRect();
   return [.15,.5,.85].every(offset=>el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height*offset)));
  }),route+': the visible part of the overlay must receive taps above its card');

  await control.focus();
  await p.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  assert(await control.evaluate(el=>document.activeElement===el),route+': Escape returns to the trigger');

  await tapWithoutScrolling(control);
  await panel.waitFor();
  await p.touchscreen.tap(4,130);
  await panel.waitFor({state:'hidden'});
  assert.equal(await control.getAttribute('aria-expanded'),'false',route+': outside tap dismisses');

  await tapWithoutScrolling(control);
  await panel.waitFor();
  if(route==='allianceBuildings') {
   const target=p.locator(toggle).nth(1);
   await tapWithoutScrolling(target);
   await frameTick();
   assert.equal(await control.getAttribute('aria-expanded'),'false');
   assert.equal(await target.getAttribute('aria-expanded'),'true','Tapping the other level opens its list');
   await target.focus();
   await p.keyboard.press('Escape');
   await panel.waitFor({state:'hidden'});
   await tapWithoutScrolling(control);
   await panel.waitFor();
  }
  await panel.locator('button').nth(1).tap();
  assert.equal(await control.getAttribute('aria-expanded'),'false');
 }
 assert.deepEqual(errors,[]);
 console.log('Mobile layout: BioLab, Tifa, alliance levels and ranks overlay without moving calculations; artifact details still reveal their description.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
