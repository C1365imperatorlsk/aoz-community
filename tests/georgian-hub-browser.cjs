'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const candidate = path.resolve(__dirname, '..');
const baseline = process.env.AOZ_REFERENCE_ROOT;
const origin = 'https://aoz-localization.test/';
const mobileWidths = [320, 390, 412];

async function open(browser, {root = candidate, width = 390, locale = 'ka-GE', telegram} = {}) {
  const context = await browser.newContext({
    locale, viewport:{width, height:840}, isMobile:true, hasTouch:true,
    reducedMotion:'reduce', serviceWorkers:'block'
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'telegram.org' && url.pathname.endsWith('/telegram-web-app.js')) {
      const user = JSON.stringify({id:101, language_code:telegram});
      return route.fulfill({contentType:'application/javascript', body:telegram ?
        'window.Telegram={WebApp:{platform:"android",initData:"offline-test",initDataUnsafe:{user:' +
        user + '},ready(){},expand(){}}};' : ''});
    }
    if (url.origin + '/' !== origin) return route.abort();
    const file = path.resolve(root, decodeURIComponent(url.pathname.slice(1)) || 'index.html');
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return route.fulfill({status:404});
    }
    return route.fulfill({path:file});
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.evaluate(() => window.aozFinishSplash?.());
  return {context, page, errors};
}

async function chooseLanguage(page, code, expected = code) {
  await page.locator('#hubLanguageToggle').click();
  await page.locator('.hlpOption[data-language="' + code + '"]').click();
  await page.waitForFunction(id => document.documentElement.lang === id, expected);
  await page.evaluate(() => window.aozFinishSplash?.());
}

async function calculate(page, {createGoal = true} = {}) {
  await page.evaluate(() => hubShow('build', false));
  for (const [id, value] of [['building','wall'],['from','1'],['to','3']]) {
    await page.locator('#' + id).selectOption(value, {force:true});
  }
  await page.locator('#calc').click();
  const raw = await page.locator('#result .line strong').allTextContents();
  const totals = raw.filter(value => /\d/u.test(value)).map(value => value.replace(/[^\d→]/gu, ''));
  assert(totals.length >= 2);
  if (createGoal) await page.locator('[data-add-build-goal]').click();
  await page.evaluate(() => hubShow('city', false));
  await page.locator('[data-city-field="main"]').selectOption('20', {force:true});
  await page.locator('[data-city-field="target"]').selectOption('22', {force:true});
  await page.locator('[data-city-jump="stock"]').click();
  await page.locator('[data-city-stock="1"]').fill('2500000');
  await page.evaluate(() => document.activeElement.blur());
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('aozMyCity_v1')));
  assert.equal(data.profiles.global.stock[1], '2500000');
  assert.equal(data.profiles.global.levels.main, 20);
  assert.equal(data.profiles.global.target, 22);
  if (createGoal) {
    const goals = data.profiles.global.systems?.goalQueue?.items;
    assert(goals?.some(goal => goal.kind === 'build' && goal.building === 'wall' && goal.target === 3));
  }
  return {totals, data};
}

function withoutGoalIds(data) {
  const copy = structuredClone(data);
  const queue = copy.profiles.global.systems?.goalQueue;
  if (queue?.items) for (const item of queue.items) delete item.id;
  return copy;
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox']});
  try {
    let reference;
    if (baseline) {
      const {context,page} = await open(browser, {root:baseline, locale:'en-US'});
      try {reference = await calculate(page);} finally {await context.close();}
    }
    for (const width of mobileWidths) {
      const {context,page,errors} = await open(browser,{width});
      try {
        assert.equal(await page.locator('html').getAttribute('lang'),'ka');
        assert.equal(await page.locator('html').getAttribute('dir'),'ltr');
        const search = page.getByRole('searchbox',{name:'ძიება აპში'});
        await search.fill('City Wall');
        await page.locator('.at-result-item').filter({hasText:'City Wall'}).first().waitFor();
        const stat = page.locator('.at-stat-summary strong');
        for (const name of ['ჯარის შეტევა', 'Troop attack']) {
          await search.fill(name + ' +1%');
          await stat.filter({hasText:'ჯარის შეტევა'}).waitFor();
          assert((await page.locator('.at-result-item').count()) > 0);
        }
        await search.fill('არარსებული ტესტური ტექსტი');
        await page.getByText('შედეგები ვერ მოიძებნა',{exact:true}).waitFor();
        await chooseLanguage(page,'en');
        assert.equal(await page.getByRole('searchbox',{name:'Search the app'}).inputValue(),'არარსებული ტესტური ტექსტი');
        await chooseLanguage(page,'auto','ka');
        assert.equal(await search.inputValue(),'არარსებული ტესტური ტექსტი');
        await search.fill('attack');
        const filter = page.locator('.at-filterbar button').filter({hasText:'ტექნოლოგია'}).first();
        await filter.click();
        assert.equal(await filter.getAttribute('aria-pressed'),'true');
        await chooseLanguage(page,'en');
        const techFilter = page.locator('.at-filterbar button').filter({hasText:'Technology'}).first();
        await techFilter.waitFor();
        assert.equal(await techFilter.getAttribute('aria-pressed'),'true');
        await chooseLanguage(page,'ka');
        assert.equal(await search.inputValue(),'attack');
        assert.equal(await filter.getAttribute('aria-pressed'),'true');
        await search.fill('');
        const state = await calculate(page);
        if (reference) {
          assert.deepEqual(state.totals,reference.totals);
          assert.deepEqual(withoutGoalIds(state.data),withoutGoalIds(reference.data));
        }
        await chooseLanguage(page,'en');
        await chooseLanguage(page,'ka');
        await page.reload();
        assert.equal(await page.locator('#lang').inputValue(),'ka');
        await page.evaluate(() => hubShow('city', false));
        assert.equal(await page.locator('[data-city-field="main"]').inputValue(),'20');
        assert.equal(await page.locator('[data-city-field="target"]').inputValue(),'22');
        assert.equal(await page.locator('[data-city-stock="1"]').inputValue(),'2500000');
        assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('aozMyCity_v1'))),state.data);
        for (const route of ['home','tools','guides','build','city','titan','plane','officer','biolab','island','tech','editor','artifacts','decorations','commander','recruitment','allianceBuildings','militaryRanks','download','install','feedback']) {
          await page.evaluate(route => hubShow(route,false),route);
          const viewport = await page.evaluate(() => ({
            width:innerWidth, content:document.documentElement.scrollWidth, active:hubActive,
            hasCopy:/[ა-ჰ]/u.test(document.getElementById(hubScreens[hubActive])?.innerText)
          }));
          assert.equal(viewport.active,route);
          assert(viewport.content <= viewport.width, width + 'px: ' + route);
          if (['home','tools','guides','build','city','titan','plane','officer','island','editor','download','install','feedback'].includes(route)) {
            assert(viewport.hasCopy,width + 'px: Georgian text in ' + route);
          }
        }
        await page.evaluate(() => hubShow('officer',false));
        const officerSearch=page.locator('#hubOfficer input[type="search"]');
        await officerSearch.fill('Tifa');
        const category=page.locator('#hubOfficer .oh-filter button').nth(1);
        await category.click();
        await chooseLanguage(page,'en');
        assert.equal(await officerSearch.inputValue(),'Tifa');
        assert.equal(await category.getAttribute('aria-pressed'),'true');
        await chooseLanguage(page,'ka');
        assert.equal(await officerSearch.inputValue(),'Tifa');
        assert.equal(await category.getAttribute('aria-pressed'),'true');
        assert.deepEqual(errors,[]);
        console.log(width + 'px: Georgian UI, search, language switch, calculator, goals and profile persistence passed');
      } finally {await context.close();}
    }
    for (const telegram of ['ka','ka-GE']) {
      const {context,page,errors} = await open(browser,{locale:'en-US',telegram});
      try {
        assert.equal(await page.locator('#lang').inputValue(),'ka');
        await chooseLanguage(page,'ru');
        await page.reload();
        assert.equal(await page.locator('#lang').inputValue(),'ru');
        await chooseLanguage(page,'auto','ka');
        assert.deepEqual(errors,[]);
      } finally {await context.close();}
    }
    console.log('Telegram fixture: ka and ka-GE, manual override, restart and Auto passed');
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
