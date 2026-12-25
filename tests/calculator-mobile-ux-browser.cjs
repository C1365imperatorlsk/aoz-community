'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const base = 'http://aoz.test';
const profiles = [[320, 'en'], [390, 'de'], [430, 'ar']];

async function openTool(page, index) {
  await page.locator('.at-nav button').nth(1).tap();
  await page.locator('#hubTools .at-open[data-route="'+index+'"]').tap();
}

async function checkPicker(page, index, triggerSelector, panelSelector, resultSelector, choice) {
  await openTool(page, index);
  const trigger = page.locator(triggerSelector).first();
  const panel = page.locator(panelSelector);
  const result = page.locator(resultSelector);
  const original = await result.innerText();
  const documentTop = locator => locator.evaluate(el => el.getBoundingClientRect().top + scrollY);
  await trigger.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 100));
  const topBefore = await documentTop(result);

  await trigger.tap();
  await panel.waitFor({state: 'visible'});
  assert.equal(await documentTop(result), topBefore, 'opening leaves the result in place');
  const triggerBox = await trigger.boundingBox();
  const panelBox = await panel.boundingBox();
  const dockBox = await page.locator('.at-nav').boundingBox();
  assert(panelBox.y + panelBox.height <= triggerBox.y + 1, 'popup opens above a trigger near the dock');
  assert(panelBox.y + panelBox.height < dockBox.y, 'popup never reaches the dock');
  assert(await panel.locator('button').first().evaluate(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < 0) return false;
    return el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  }), 'the first item can be tapped');

  await trigger.focus();
  await page.keyboard.press('Escape');
  await panel.waitFor({state: 'hidden'});
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert(await trigger.evaluate(el => el === document.activeElement));
  await trigger.tap();
  await panel.waitFor({state: 'visible'});
  await page.touchscreen.tap(3, 350);
  await panel.waitFor({state: 'hidden'});
  assert.equal(await result.innerText(), original, 'dismissing does not select a value');
  await trigger.tap();
  await panel.locator('button').nth(choice).tap();
  await panel.waitFor({state: 'hidden'});
  assert.notEqual(await result.innerText(), original);
}

async function checkFilter(page, selector) {
  const chips = page.locator(selector);
  const first = await chips.nth(0).boundingBox();
  const second = await chips.nth(1).boundingBox();
  assert.equal(first.y, second.y, 'the first two filter chips share a row');
  assert(first.height >= 44 && second.height >= 44, 'filter controls have 44px touch targets');
  await chips.nth(1).focus();
  await page.keyboard.press('Enter');
  assert.equal(await chips.nth(1).getAttribute('aria-pressed'), 'true');
  assert(await chips.nth(1).evaluate(el => el === document.activeElement));
}

async function checkCompound(heading) {
  const lines = await heading.evaluate(el => {
    const word = el.firstChild;
    const range = document.createRange();
    range.setStart(word, 0);
    range.setEnd(word, word.textContent.split(/\s/)[0].length);
    return range.getClientRects().length;
  });
  assert.equal(lines, 1, 'the first compound word stays on one line');
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.AOZ_CHROMIUM, args: ['--no-sandbox']});
  try {
    for (const [width, lang] of profiles) {
      const context = await browser.newContext({
        viewport: {width, height: 844}, locale: lang, isMobile: true, hasTouch: true, serviceWorkers: 'block'
      });
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          return route.fulfill({status: 404});
        }
        return route.fulfill({path: file, contentType: /\.(m?js)$/.test(file) ? 'application/javascript' : undefined});
      });
      const page = await context.newPage();
      await page.goto(base);
      await page.locator('#aozSplash').waitFor({state: 'hidden'});
      await page.locator('.au-news button').last().tap();
      await checkPicker(page, 'allianceBuildings', '.aoz-alliance-level-toggle', '.aoz-alliance-options', '.aoz-alliance-summary', 2);
      await checkPicker(page, 'militaryRanks', '.ranks-choose', '.ranks-grid', '.ranks-head h3', 1);

      await openTool(page, 'officer');
      await checkFilter(page, '.oh-filter .oh-chip');
      const search = page.locator('.oh-search');
      assert.equal(await search.evaluate(el => parseFloat(getComputedStyle(el).fontSize)), 16);
      await search.fill('Doc');
      assert.equal(await page.locator('.oh-card').count(), 1);
      await page.locator('.oh-card').tap();
      await page.locator('.oh-profile').waitFor();

      await openTool(page, 'island');
      await page.locator('.is-tile').nth(1).tap();
      await checkFilter(page, '.is-filters .is-chip');
      await page.locator('.is-card').first().tap();
      await page.locator('.is-profile').waitFor();

      if (lang === 'de') {
        await openTool(page, 'recruitment');
        await checkCompound(page.locator('.exp-recruit h1'));
        await openTool(page, 'tech');
        await page.locator('.tech-card').first().tap();
        await checkCompound(page.locator('.tech-profile h2'));
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log('Mobile calculator UX checks passed at 320, 390 and 430px (en, de and ar)');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
