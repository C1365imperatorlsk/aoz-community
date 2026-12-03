'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

const base = 'http://aoz.test';
const entry = base + '/collections/artifacts.html?lang=';
const resolve = u => path.join(__dirname, '..', u.pathname);
(async () => {
 const browser = await chromium.launch({executablePath:process.env.AOZ_CHROMIUM, args:['--no-sandbox','--disable-dev-shm-usage']});
 try {
  const page = await browser.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
  const errors = [];
  let pilot = false;
  let failDraft = false;
  let draftRequests = 0;
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
   const u = new URL(route.request().url());
   if (u.origin !== base) return route.abort();
   const file = resolve(u);
   if (/\/localization\/drafts\/zh-Hans\/artifacts\.json$/.test(u.pathname)) {
    draftRequests++;
    if (failDraft) return route.fulfill({status:404,body:'Missing test draft'});
   }
   if (!fs.existsSync(file)) return route.fulfill({status:404,body:'Not found'});
   if (pilot && u.pathname === '/data/hub-locales.js') {
    const registry = fs.readFileSync(file,'utf8');
    const patched = registry.replace(/('zh-hans','zh-Hans','[^']*','[^']*',)false/, '$1true');
    assert.notEqual(registry,patched,'enable the pilot only in this intercepted response');
    return route.fulfill({contentType:'application/javascript',body:patched});
   }
   return route.fulfill({path:file,contentType:/\.m?js$/.test(file)?'application/javascript':undefined});
  });
  const expect = async (locator, text) => assert.equal(await locator.textContent(),text);
  const ready = async () => page.locator('.artifact-card').first().waitFor();
  await page.goto(entry+'zh-Hans'); await ready();
  await expect(page.locator('h1'),'Artifacts');
  assert.equal(draftRequests,0);
  await page.locator('[data-mode=upgrade]').click();
  const englishValues = await page.locator('.art-result dd').allTextContents();
  const englishSteps = await page.locator('.art-plan-pair select').last().locator('option').allTextContents();

  pilot = true;
  await page.goto(entry+'zh-CN'); await ready();
  await expect(page.locator('h1'),'神器');
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-Hans');
  assert.equal(await page.locator('html').getAttribute('dir'),'ltr');
  assert.ok(draftRequests>0);
  const catalogSearch=page.getByRole('searchbox',{name:'搜索神器'});
  for (const term of ['黄金狙击手','Ｇｏｌｄ： Ｓｎｉｐｅｒ']) {
   await catalogSearch.fill(term);
   assert.equal(await page.locator('.artifact-card').count(),1);
   await expect(page.locator('.artifact-card strong'),'黄金狙击手');
  }
  await catalogSearch.fill('not-an-item');
  await expect(page.locator('.art-header .note'),'未找到匹配的神器。');
  await page.locator('[data-mode=sets]').click();
  await expect(page.locator('.artset>summary').first(),'璀璨珍宝 · 4');
  const effects=await page.locator('.artset .art-effects dt').allTextContents();
  assert.ok(effects.length&&effects.every(x=>/\p{Script=Han}/u.test(x)));
  assert.ok((await page.locator('.artset .art-effects dd').allTextContents()).includes('效果尚未核实'));
  await page.locator('[data-mode=upgrade]').click();
  const labels=await page.locator('.art-result dt').allTextContents();
  assert.ok(labels.includes('所需碎片')&&labels.includes('还缺')&&labels.includes('增加的战力'));
  assert.deepEqual(await page.locator('.art-result dd').allTextContents(),englishValues);
  assert.deepEqual((await page.locator('.art-plan-pair select').last().locator('option').allTextContents()).map(x=>x.replace(' 星','★')),englishSteps);
  await page.locator('[data-input=inventory]').fill('2');
  assert.equal(Number(await page.locator('.art-result dd').nth(1).textContent()),Number(englishValues[1])-2);
  await page.locator('.art-picker-trigger').click();
  await page.getByRole('searchbox',{name:'搜索神器'}).fill('黄金狙击手');
  assert.equal(await page.locator('.art-picker-option').count(),1);
  await page.locator('.art-picker-option').click();
  assert.match(await page.locator('.art-picker-trigger').textContent(),/黄金狙击手/);

  const prior=draftRequests;
  await page.goto(entry+'zh-Hant'); await ready();
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-Hant');
  await expect(page.locator('h1'),'神器');
  await page.locator('[data-mode=upgrade]').click();
  assert.match(await page.locator('.art-picker-trigger').textContent(),/Gold: Infantry/);
  assert.equal(draftRequests,prior);
  failDraft = true;
  await page.goto(entry+'zh-CN'); await ready();
  await expect(page.locator('h1'),'Artifacts');
  assert.deepEqual(errors,[]);
  console.log('Artifacts zh-Hans: release gate, catalog, both searches, sets, effects, upgrade numbers, zh-Hant regression, missing-draft fallback passed.');
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
