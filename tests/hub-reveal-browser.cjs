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
 const waitForMotion=async start=>{
  await p.waitForFunction(y=>window.scrollY>y,start);
  if(process.env.AOZ_REVEAL_SMOOTH)await p.waitForTimeout(500);
 };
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
 await waitForMotion(start);
 assert(await before()>start,'Officer dropdown should scroll up above bottom navigation');
 await firstVisible(officer.getByRole('listbox'),125);
 const options=officer.getByRole('listbox').getByRole('option');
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
 await align(sum,foot-43);
 const artifactStart=await before();
 await tapWithoutScrolling(sum);
 await waitForMotion(artifactStart);
 assert.equal(await set.getAttribute('open'),'');
 assert(await before()>artifactStart,'Opening an artifact set should reveal its description in the parent viewport');
 await firstVisible(set.locator('.art-set-description'),28);
 assert.equal(await set.locator('[data-effect="50462950"] [data-stars="10"] dd').innerText(),'×12');
 assert.deepEqual(errors,[]);
 console.log('Telegram layout: Tifa picker, visible controls stay put, artifact frame reveals set description; selected skill and ×12 preserved.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
