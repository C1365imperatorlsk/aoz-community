const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const origin='https://aoz.test', root=path.resolve(__dirname,'..');
 const page=await browser.newPage({viewport:{width:390,height:840},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(5000);
 const effectPaths=['/data/effect-source-stats.js','/data/effect-source-modes.js','/data/effect-search.js'];
 const statPaths=['/data/combat-stat-index.js','/data/combat-stat-search.js'];
 const requestedEffects=[],requestedStats=[];
 let failStats=true;
 let releaseIndex;
 const holdIndex=new Promise(resolve=>{releaseIndex=resolve});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
 if(statPaths.includes(url.pathname)){
  requestedStats.push(url.pathname);
  if(url.pathname===statPaths[0])await holdIndex;
 }
 if(effectPaths.includes(url.pathname)){
  requestedEffects.push(url.pathname);
  if(failStats&&url.pathname===effectPaths[0]){
   failStats=false;
   return route.abort('failed');
  }
 }
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
 return route.fulfill({path:file});});
 await page.addInitScript(()=>{
  localStorage.setItem('aozHub.whatsNew.1.3.888','1');
  if(!localStorage.getItem('aozHubManualLang'))localStorage.setItem('aozHubManualLang','ru');
 });
 await page.goto(origin);await page.evaluate(()=>window.aozFinishSplash?.());
 const input=page.locator('.at-searchline input'),result=page.locator('.at-result-item');
 const submit=page.locator('.at-search-submit');
 const waitForEffects=()=>page.waitForFunction(()=>typeof AOZEffectSearch!=='undefined'&&
   typeof AOZCombatModeRows!=='undefined'&&typeof AOZCombatStatOwners!=='undefined');
 assert.deepEqual(requestedEffects,[],'Search scripts are absent from the initial load');
 assert.deepEqual(requestedStats,[],'Combat index is absent from the initial load');
 await input.evaluate(el=>{el.value='мэрия';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await result.filter({hasText:'Мэрия'}).first().waitFor();
 await page.waitForFunction(()=>typeof AOZEffectSearch!=='undefined'&&typeof AOZCombatModeRows!=='undefined');
 await page.waitForFunction(()=>!document.querySelector('script[src*="effect-source-stats.js"]'));
 assert.equal(await page.evaluate(()=>typeof AOZCombatStatOwners),'undefined');
 await input.fill('Понижение защиты врага в дальнем бою 5,2%');
 assert.equal(await page.locator('.at-results').getAttribute('aria-busy'),'true');
 assert.equal(await result.count(),0);
 releaseIndex();
 await page.locator('.at-stat-summary strong').waitFor();
 await input.fill('фиолетовый щит с сотами');
 await waitForEffects();
 await result.first().locator('.at-effect-description').waitFor();
 assert.equal(requestedEffects.filter(url=>url===effectPaths[0]).length,2);
 assert.equal(requestedEffects.length,4,'Retry fetches only the failed dependency');
 assert.deepEqual([...requestedStats].sort(),[...statPaths].sort());
 await page.evaluate(()=>localStorage.setItem('aozHubManualLang','es'));await page.reload();
 await page.evaluate(()=>window.aozFinishSplash?.());
 await input.focus();await waitForEffects();
 for(const action of [
  ()=>input.press('Enter'),
  ()=>input.evaluate(i=>i.form.requestSubmit()),
  ()=>input.evaluate(i=>i.dispatchEvent(new Event('search',{bubbles:true}))),
  ()=>submit.tap()
 ]){
  await input.fill('escudo morado');
  const before=await result.allTextContents();assert(before.length>1);
  await action();
  assert.equal(await input.inputValue(),'escudo morado');
  assert.deepEqual(await result.allTextContents(),before);
  assert(await page.locator('#hubHome').isVisible(),'Search must not open a result');
 }
 await result.first().tap();assert(!(await page.locator('#hubHome').isVisible()),'Explicit selection opens result');
 await page.evaluate(()=>localStorage.setItem('aozHubManualLang','ru'));await page.reload();await page.evaluate(()=>window.aozFinishSplash?.());

 await input.focus();await waitForEffects();
 const find=async(q,label)=>{await input.fill(q);return result.filter({hasText:label}).first()};
 const statHeadline=page.locator('.at-stat-summary strong');
 const statNote=page.locator('.at-stat-summary p');
 const filter=page.locator('.at-filterbar');
 const melee='Снижение урона для войска ближнего боя от бойцов ближнего, дальнего и среднего боя 3,0%';
 const enemyDefense='Понижение защиты врага в дальнем бою 5,2%';
 await input.fill(melee);
 await statHeadline.waitFor();
 assert.match(await statNote.textContent(),/нескольких бонусов/);
 assert.equal(await result.count(),2);
 assert.match(await result.first().textContent(),/Пулемёт · Уровень 20/);
 for(const submitQuery of [()=>submit.tap(),()=>input.press('Enter')]){
  const before=await result.allTextContents();
  await submitQuery();
  assert.equal(await input.inputValue(),melee);
  assert.deepEqual(await result.allTextContents(),before);
  assert(await page.locator('#hubHome').isVisible());
 }
 await page.setViewportSize({width:320,height:780});
 assert(await filter.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert(await filter.getByRole('button').evaluateAll(buttons=>buttons.every(b=>b.offsetHeight>=44&&b.offsetWidth>=44)));
 await filter.getByRole('button',{name:'Самолёты',exact:true}).tap();
 assert.equal(await result.count(),1);
 await result.first().tap();
 assert.equal(await page.locator('#hubPlane .epJump select').inputValue(),'84148237');
 assert.match(await page.locator('#hubPlane details.epCard[open]').filter({hasText:/Снижение урона ближнему бою/}).innerText(),/Пулемёт.*20/);
 await page.locator('#hubHistoryBack').tap();
 assert.equal(await input.inputValue(),melee,'Back restores the source query');
 assert.equal(await filter.getByRole('button',{name:'Самолёты',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(await result.count(),1);
 await page.setViewportSize({width:390,height:840});
 await filter.getByRole('button',{name:'Все',exact:true}).tap();
 await result.filter({hasText:'Сильная воля'}).tap();
 const strongWill=page.frameLocator('#hub-artifacts iframe').locator('.artset[open]').filter({hasText:'Сильная воля'});
 await strongWill.locator('[data-effect="50397384"] [data-stars="4"]').waitFor();

 for(const [title,level] of [['Зал игровых автоматов',1],['Полярная звезда',11]]){
  await input.fill(enemyDefense);
  const target=result.filter({hasText:title});
  assert.match(await target.textContent(),new RegExp('Уровень '+level));
  await target.tap();
  await page.getByRole('heading',{name:title,exact:true}).waitFor();
 }
 await input.fill(enemyDefense);
 await result.filter({hasText:'Узел 200'}).tap();
 const gene=page.frameLocator('#hubBiolab iframe').locator('#aozGeneSearchTarget');
 await gene.getByRole('heading',{name:'Узел 200'}).waitFor();
 assert.match(await gene.textContent(),/Понижение защиты врага в дальнем бою.*8/);
 await input.fill(enemyDefense);
 await result.filter({hasText:/Доп. характеристика · Simon/}).tap();
 assert.match(await page.locator('#hubOfficer').innerText(),/Simon/);

 await input.fill('Бонус к атаке войск 97');
 await statHeadline.waitFor();
 assert.match(await statHeadline.textContent(),/Возможное совпадение.*Дополнительная атака/);
 assert.match(await statNote.textContent(),/не подтверждена/);
 assert.equal(await result.count(),0);
 await submit.tap();assert.equal(await input.inputValue(),'Бонус к атаке войск 97');
 await input.fill('Дополнительная атака × численность войск 97');
 assert.match(await statNote.textContent(),/Абсолютная величина/);
 assert(await result.count()>1);
 assert(!(await result.allTextContents()).join('').includes('%'));
 await input.fill('Дополнительная атака × численность войск 97%');
 assert.equal(await result.count(),0);
 assert.match(await statNote.textContent(),/Единица измерения/);
 await input.fill('Атака в ближнем бою 12%');
 await filter.getByRole('button',{name:/командир/i}).tap();
 await result.filter({hasText:/Храбрость/}).tap();
 await page.frameLocator('#hubCommander iframe').locator('#bTitle').filter({hasText:'Храбрость'}).waitFor();
 await input.fill('Снижение урона от войск дальнего боя 4%');
 const gearSkill=result.filter({hasText:/Сопротивление дальнему бою · Механический захват/});
 assert.match(await gearSkill.textContent(),/Уровень детали 15/);
 await gearSkill.tap();
 await page.locator('#hubOfficer h3').filter({hasText:'Сопротивление дальнему бою'}).waitFor();
 await input.fill('Защита в дальнем бою 15%');
 await result.filter({hasText:/^Броня дальнего боя IТехнологии/}).tap();
 await page.locator('#hubTech .tech-profile h2').filter({hasText:'Броня дальнего боя I'}).waitFor();
 await input.fill('Атака войск 12%');
 const titanFilter=filter.getByRole('button',{name:'Титаны',exact:true});
 await titanFilter.tap();await result.filter({hasText:'Императрица'}).tap();
 assert.equal(await page.locator('#tWho').inputValue(),'1');
 assert(await page.locator('#etPanel [data-equipment-index="2"]').evaluate(x=>x.open));
 await input.fill('Атака войск 12%');
 await filter.getByRole('button',{name:'Украшения города',exact:true}).tap();
 await result.filter({hasText:/^Лучший Владыка катастроф/}).tap();
 await page.frameLocator('#hub-decorations iframe').locator('#scope .picker button[aria-controls="picker-body"]')
  .filter({hasText:'Лучший Владыка катастроф'}).waitFor();
 await page.locator('.at-navbtn').first().tap();
 await page.locator('#hubHome').waitFor();

 await input.fill('щит');
 const matches=await result.count();assert(matches>1);
 await input.press('Enter');
 assert.equal(await input.inputValue(),'щит');assert.equal(await result.count(),matches);
 assert(await result.first().isVisible());assert(await page.locator('#hubHome').isVisible());
 assert.equal(await input.evaluate(el=>el===document.activeElement),false);
 await input.fill('фиолетовый щит с сотами');
 assert.match(await result.first().textContent(),/Мини-бар у воды/);
 assert.match(await result.first().textContent(),/Внешний вид не подтверждён/);
 assert.equal(await result.filter({hasText:/Кровавое пиршество|Псионический щит/}).count(),0);
 await result.first().click();
 await page.getByRole('heading',{name:'Мини-бар у воды'}).waitFor();
 assert(await page.locator('#hubIsland').getByText(/Энергетический щит/).first().isVisible());
 const force=await find('защитное силовое поле',/Силовое поле|силовое поле/i);
 await force.click();
 await page.locator('#hubOfficer').waitFor(); assert.match(await page.locator('#hubOfficer').innerText(),/Защитное силовое поле/i);
 const talent=await find('Кровавое пиршество',/Кровавое пиршество/);await talent.click();
 assert(await page.locator('#etPanel [data-talent-index="6"]').evaluate(x=>x.open));
 const bio=await find('псионический щит',/Псионический щит/);await bio.click();
 assert(await page.locator('#hubBiolab').isVisible());
 const rocket=await find('ракеты самолёта',/Тактическая ракета/);await rocket.click();
 assert.equal(await page.locator('#hubPlane .epJump select').inputValue(),'101449731');
 const revive=await find('воскрешение самолёта',/Рекомбинантный луч/i);
 await revive.click();assert.equal(await page.locator('#hubPlane .epJump select').inputValue(),'101646343');
 const tifa=await find('золотая бомба',/Тифа|Tifa/i);await tifa.click();
 assert(await page.locator('#hubOfficer').isVisible());
 const spirit=await find('защита энергии источника',/Защита энергии источника/);await spirit.click();
 assert.equal(await page.locator('#tWho').inputValue(),'0');
 assert(await page.locator('#etPanel [data-talent-index="6"]').evaluate(x=>x.open));
 const knock=await find('отбрасывание',/Фонтан энергии/);assert(await knock.isVisible());
 await input.fill('цепная молния по задней линии');
 assert.match(await result.first().innerText(),/Электромагнит/);
 await result.first().tap();
 const reference=page.locator('#hubCombatReference');
 assert(await reference.isVisible());
 assert.equal(await reference.evaluate(el=>el.tagName),'SECTION');
 assert.match(await reference.innerText(),/задний ряд/);
 await page.keyboard.press('Escape');assert(await reference.isHidden());
 assert.equal(await input.inputValue(),'цепная молния по задней линии');
 const awaken=await find('железный барьер',/Железный барьер/);await awaken.tap();
 assert.equal(await page.locator('#tMode').inputValue(),'awakening');
 assert(await page.locator('#etPanel [data-equipment-index="1"]').evaluate(x=>x.open));

 await input.fill('какие механические тараканы появляются в бою');
 assert(await page.locator('.at-effect-notice').isVisible());
 assert.match(await result.first().innerText(),/Механический голем/i);
 await result.first().tap();
 assert.equal(await page.locator('#hubPlane .epJump select').inputValue(),'101449732');
 await input.fill('летающая женщина морозная королева');
 assert(await page.locator('.at-effect-notice').isVisible());
 assert.match(await result.first().innerText(),/Лучшая королева холода/i);
 await result.first().tap();
 const queen=page.frameLocator('#hub-decorations iframe');
 await queen.locator('#scope .picker button[aria-current="true"]').filter({hasText:'Лучшая королева холода'}).waitFor();
 await input.fill('значок перечёркнутого пистолета');
 assert(await page.locator('.at-effect-notice').isVisible());
 assert.match(await result.first().innerText(),/Осечка.*обычные атаки/s);
 assert.equal(await result.locator('.at-effect-description').count(),2);

 await input.fill('на поле боя появляется копия императрицы');await submit.tap();
 assert.match(await result.first().textContent(),/Деление/);
 await result.first().tap();
 assert.equal(await page.locator('#tWho').inputValue(),'1');
 assert(await page.locator('#etPanel [data-talent-index="12"]').evaluate(x=>x.open));

 const art=await find('ракетная турель',/Ракетная турель/);await art.click();
 const artFrame=page.frameLocator('#hub-artifacts iframe');
 await artFrame.locator('.artset[open]').filter({hasText:'Ракетная турель'}).waitFor();
 const island=await find('разрушитель щитов',/Баскетбольн/);await island.click();
 await page.getByRole('heading',{name:/Баскетбольн/}).waitFor();
 await input.fill('боевые эффекты');
 assert.equal(await result.count(),30);
 assert.match(await page.locator('.at-resultcount').innerText(),/\d{3}/);
 await input.fill('возрождение в Треугольной войне');
 assert.match(await result.first().textContent(),/Монета возрождения/);
 assert.equal(await result.filter({hasText:/Временное возрождение|Рекомбинантный луч/}).count(),0);
 await result.first().tap();
 assert.match(await reference.innerText(),/Один раз за бой/);
 await page.keyboard.press('Escape');
 const phone=await find('Алмазный телефон',/Алмазный телефон/);await phone.tap();
 await page.frameLocator('#hub-artifacts iframe').locator('.art-picker-trigger').filter({hasText:/Алмазный телефон/}).waitFor();
 const disaster=await find('приказ бедствия',/Приказ бедствия/);await disaster.tap();
 await page.frameLocator('#hub-decorations iframe').locator('#scope .picker button[aria-current="true"]').filter({hasText:/Владыка катастроф/}).waitFor();
 const gear=await page.evaluate(()=>document.querySelector('#hubOfficer').aozEffectEntries());
 assert.equal(gear.filter(r=>r.option.mode===7).length,50);
 assert.equal(gear.filter(r=>r.option.mode==='basic').length,34);
 assert.equal(gear.filter(r=>r.option.mode===7).reduce((n,r)=>n+r.stats.length,0),164);
 const prev=await find('мэрия',/Мэрия/);assert(await prev.isVisible());
 for(const lang of ['en','ru','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id']){
  await page.evaluate(lang=>localStorage.setItem('aozHubManualLang',lang),lang);
  await page.setViewportSize({width:lang==='ar'?320:390,height:840});
  await page.reload();await page.evaluate(()=>window.aozFinishSplash?.());
  await input.focus();await waitForEffects();
  const [catalog,shield,purple]=await page.evaluate(l=>{const q=AOZEffectSearch.queries(l);return [q[0],q[1],q[18]]},lang);
  await input.fill(purple);
  assert(await result.first().locator('.at-effect-description').isVisible(),lang+' target');
  const visualCount=await result.locator('.at-effect-description').count();
  assert(visualCount>=2,lang+' separate candidates');
  await input.fill(shield);await input.press('Enter');
  assert(await result.first().isVisible(),lang+' Enter');
  assert.equal(await input.inputValue(),shield,lang+' Enter preserves query');
  await input.fill(catalog);assert.equal(await result.count(),30,lang+' catalog');
  const localizedReport=await page.evaluate(l=>AOZCombatStats.stats[50397438].labels[l][0],lang);
  await input.fill(localizedReport+' 5.2%');
  await statHeadline.waitFor();
  assert.equal(await statHeadline.textContent(),localizedReport,lang+' report title');
  assert.equal(await result.count(),17,lang+' verified sources');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' no horizontal overflow');
 }
 await page.evaluate(()=>localStorage.setItem('aozHubManualLang','ru'));
 await page.setViewportSize({width:320,height:780});await page.reload();
 await page.evaluate(()=>window.aozFinishSplash?.());
 const building=page.locator('.at-panel .at-open').filter({hasText:'Строительство'});
 assert.equal(await building.locator('span').evaluate(span=>{
  const range=document.createRange();range.selectNodeContents(span);
  return range.getClientRects().length;
 }),1,'The ordinary tile gives the label space below its pin');
 await page.locator('.at-panel .at-head button').first().tap();
 const focusedToggle=page.locator('[data-tool-key="build"] input');
 await focusedToggle.focus();
 await page.keyboard.press('Space');
 assert(await focusedToggle.evaluate(el=>el===document.activeElement),'Toggling a tool retains focus');
 assert.equal(await focusedToggle.isChecked(),false);
 assert(await focusedToggle.evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.at-actions').getBoundingClientRect().top));
 await input.tap();
 await input.fill('щит');
 await result.first().waitFor();
 await page.waitForFunction(()=>typeof AOZEffectSearch==='object');
 await page.evaluate(()=>{
  Object.defineProperty(visualViewport,'height',{value:410,configurable:true});
  visualViewport.dispatchEvent(new Event('resize'));
 });
 assert(await page.locator('.at-results').evaluate(el=>el.getBoundingClientRect().bottom<=visualViewport.height));
 assert(await page.locator('.at-searchline button').last().evaluate(el=>el.offsetWidth>=44));
 assert(await page.locator('.at-nav').isHidden());
 assert(await filter.isHidden());
 assert(await result.first().evaluate(el=>el.getBoundingClientRect().bottom<=visualViewport.height));
 await page.evaluate(()=>{
  delete visualViewport.height;
  visualViewport.dispatchEvent(new Event('resize'));
 });
 assert(await page.locator('.at-nav').isVisible());
 assert.deepEqual(errors,[]);
 console.log('Search, inline references, return to results, and mobile home regressions passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
