'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin='https://aoz.test',root=path.resolve(__dirname,'..');
const packs=new Set(['de','nl','fr','ja','ko','th','tr','pl','ms','id']);
const languages=['ru','en','es','vi','ar','zh','zh-hans','hr','it','pt','ka',...packs];
(async()=>{
 const {setBonusSeries}=await import('../collections/artifact-set-bonuses.mjs');
 const {localizedSet}=await import('../collections/artifact-set-copy.mjs');
 const data=require('../collections/artifact-progression.json');
 const extra=require('../collections/artifacts.global.json');
 const {sets,artifacts}=require('../collections/artifacts.json');
 const ids=[...artifacts,...extra.artifacts].map(item=>item.id).sort((a,b)=>a-b);
 assert.equal(new Set(ids).size,ids.length);
 assert.equal(sets.length,7);
 assert.equal(sets.reduce((n,s)=>n+s.stars.length,0),67);
 for(const s of sets){
  const {tiers,stats}=setBonusSeries(data.sets[s.id]);
  assert.deepEqual(tiers,s.stars);
  const grouped=localizedSet(s.id,'en').groups.flatMap(g=>g.ids);
  assert.deepEqual(grouped.sort(),stats.map(e=>e.id).sort());
  assert.equal(new Set(languages.map(lang=>localizedSet(s.id,lang).description)).size,languages.length);
 }
 assert.deepEqual(setBonusSeries(data.sets[101711875]),{tiers:[4,6,8,10,12,13,14,15],stats:[
  {id:50397384,values:[8,16,24,32,40,48,56,64]},
  {id:50397427,values:[26,52,78,104,130,156,182,208]},
  {id:50397428,values:[26,52,78,104,130,156,182,208]}
 ]});
 assert.deepEqual(setBonusSeries([[4,[[1,0]]],[6,[[2,9]]]]).stats,[{id:1,values:[0,null]},{id:2,values:[null,9]}]);
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:390,height:840},isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   const f=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
   if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({path:f});
 });
 for(const [idx,lang] of languages.entries()){
  await p.setViewportSize({width:[320,390,412][idx%3],height:850});
  const legacyGame=['v1','v3','global','china'][idx%4];
  await p.goto(origin+'/collections/artifacts'+(packs.has(lang)?'.'+lang:'')+'.html?lang='+encodeURIComponent(lang)+'&game='+legacyGame);
  const catalog=p.locator('.artifact-card');
  await catalog.first().waitFor();
  assert.deepEqual(await catalog.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.item)).sort((a,b)=>a-b)),ids,lang+' unified catalog');
  assert.equal(await p.locator('.art-edition,[data-game]').count(),0,lang);
  assert.deepEqual(await p.locator('.tools select option').evaluateAll(nodes=>nodes.map(n=>n.value)),['','5','4','3'],lang);
  const marked=p.locator('.artifact-card:has(.art-availability)');
  assert.deepEqual(await marked.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.item)).sort()),[570425413,570425414,570425415,570425416,570425417]);
  assert.equal(await marked.locator('.art-translation').count(),lang==='en'?0:5);
  assert.equal(await marked.locator('.art-unavailable').count(),5);
  if(lang==='ru')assert.deepEqual(await marked.locator('.art-availability').allInnerTexts(),Array(5).fill('Доступность в игре не подтверждена'));
  await p.locator('button[data-mode="sets"]').click();
  const cards=p.locator('.artset');
  assert.equal(await cards.count(),9);
  assert.equal(await cards.last().getAttribute('data-set'),'101711882');
  for(const [i,s] of sets.entries()){
   const card=cards.nth(i);
   await card.locator(':scope > summary').click();
   const block=card.locator('.art-set-bonuses');
   const words=localizedSet(s.id,lang);
   assert.equal(await block.locator('.art-set-description').innerText(),words.description,lang+': '+s.name);
   assert.equal(await block.locator('.art-set-requirement').last().innerText(),words.requirement,lang);
   assert.equal(await card.locator('.artifact-card').count(),s.items.length,lang);
   assert.equal(await block.evaluate(e=>e.nextElementSibling?.className),'artifact-grid',lang);
   assert.equal(await block.locator('h4').count(),words.groups.length,lang);
   const effect=({101711876:50462950,101711877:50462951})[s.id];
   if(effect){
    const multiplier=block.locator(`[data-effect="${effect}"]`);
    assert.equal(words.groups.find(group=>group.ids.includes(effect))?.unit,'multiplier',lang);
    assert.equal(await multiplier.locator('h4').innerText(),words.groups.find(group=>group.ids.includes(effect)).label,lang);
    const nf=new Intl.NumberFormat(({zh:'zh-TW'})[lang]??lang);
    assert.deepEqual(await multiplier.locator('dd').allTextContents(),[3,6,9,12,15,18,21,24].map(value=>'×'+nf.format(value)),lang);
    if(s.id===101711877)assert.match(await block.locator('[data-effect="50397255"] [data-stars="10"] dd').innerText(),/^\+[6٦]%$/);
    assert.equal(await block.locator('.art-set-requirement').count(),1,lang);
   }
   const containers=block.locator('.art-set-bonus');
   for(const group of await containers.all()){
    assert.deepEqual(await group.locator('.art-set-tier').evaluateAll(els=>els.map(e=>+e.dataset.stars)),s.stars,lang);
   }
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' no horizontal overflow');
   if(i!==1)await card.locator(':scope > summary').click();
  }
  const winter=cards.last();
  await winter.locator('summary').click();
  assert.equal(await winter.locator('.set-member .art-availability:visible').count(),5);
  assert(await winter.locator('summary .art-availability').isVisible());
  const bonus=winter.locator('.set-active');
  assert.equal(await bonus.textContent(),'');
  for(const inp of await winter.locator('.set-member input').all())await inp.fill('0');
  const format=value=>p.evaluate(([l,v])=>new Intl.NumberFormat(l).format(v),[lang,value]);
  assert.equal(await bonus.locator('dd').innerText(),'+'+await format(500));
  for(const inp of await winter.locator('.set-member input').all())await inp.fill('18');
  assert.equal(await bonus.locator('dd').innerText(),'+'+await format(3200));
  assert.equal(await winter.locator('.art-set-tier.reached').count(),19);
  if(lang==='ru'){
   assert.equal(await bonus.locator('dt').innerText(),'Лимит войск в межсерверной битве');
   assert.equal(await winter.locator('[data-effect="50462871"] h4').innerText(),'Лимит войск в межсерверной битве');
  }
  await winter.locator('.set-member input').first().fill('');
  assert.equal(await bonus.textContent(),'');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' winter');
  await winter.locator('summary').click();
  const fatal=cards.nth(7);
  await fatal.locator('summary').click();
  assert.ok((await fatal.locator('summary').textContent()).includes(extra.translations[lang][15]));
  const inputs=fatal.locator('.set-member input');
  for(const [i,n] of [4,6,3,4].entries())await inputs.nth(i).fill(String(n));
  assert.equal(await fatal.locator('.art-set-tier.next').count(),2);
  assert.equal(await fatal.locator('.art-set-tier.next').first().getAttribute('data-stars'),'4');
  await fatal.locator('.set-member button').nth(5).click();
  assert.equal(await fatal.locator('.art-set-tier.next').first().getAttribute('data-stars'),'6');
  assert.equal(await fatal.locator('.art-set-tier.reached').count(),2);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' set planner');
  await fatal.locator('summary').click();
  const set=cards.nth(1),perk=set.locator('[data-effect="50397384"]');
  assert(await perk.isVisible(),lang+' perk visible before any extra tap');
  if(lang==='ru'){
   assert.match(await perk.locator('h4').innerText(),/Снижение урона по войскам ближнего боя/);
   assert.equal(await perk.locator('[data-stars="4"] dd').innerText(),'−0,8%');
   assert.equal(await perk.locator('[data-stars="15"] dd').innerText(),'−6,4%');
   const second=set.locator('[data-effect="50397427"]');
   assert.equal(await second.locator('[data-stars="4"] dd').innerText(),'−2,6%');
   assert.equal(await second.locator('[data-stars="15"] dd').innerText(),'−20,8%');
   if(process.env.AOZ_SET_SCREENSHOT){
    await p.setViewportSize({width:410,height:920});
    await set.locator(':scope > summary').evaluate(e=>e.scrollIntoView({block:'start'}));
    await p.screenshot({path:process.env.AOZ_SET_SCREENSHOT,animations:'disabled'});
   }
   await set.locator('.artifact-card').first().click();
   assert(await p.locator('.art-picker-trigger').isVisible(),'individual calculator remains navigable');
  }
 }
 await p.addInitScript(()=>localStorage.setItem('aozHubManualLang','ru'));
 await p.goto(origin+'/?game=v3');
 await p.evaluate(()=>{window.aozFinishSplash?.();hubShow('artifacts');});
 const frame=p.frameLocator('#hub-artifacts iframe');
 await frame.locator('button[data-mode="sets"]').click();
 for(const [index,id] of [[2,50462950],[3,50462951]]){
  const card=frame.locator('.artset').nth(index);
  await card.locator(':scope > summary').click();
  assert.equal(await card.locator(`[data-effect="${id}"] [data-stars="10"] dd`).innerText(),'×12');
 }
 assert.deepEqual(errors,[]);
 console.log('Nine sets, 94 thresholds, per-item planner, Russian values, item navigation and no overflow on 21 locales');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
