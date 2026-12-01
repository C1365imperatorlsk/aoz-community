'use strict';
// UI scenarios use controlled OCR results. Actual-image accuracy is measured separately.
const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');
const engine = process.env.AOZ_TEST_ENGINE || 'chromium';
assert(['chromium', 'webkit'].includes(engine));
const {spawn} = require('node:child_process');
const path = require('node:path');

const langs = ['ru', 'en', 'es', 'vi', 'ar', 'zh', 'hr', 'it', 'pt'];
const storageKey = 'aozMyCity_v1';
const ocrStub = `const CityImportOCR = {
  limits: {files: 8, fileBytes: 1e7, batchBytes: 4e7},
  async scan(files) {
    const screen = CityImportDetails;
    const labels = Object.fromEntries(screen.stats.map(stat => [stat.id, stat.labels.en]));
    const observation = file => {
      if (!file.name.endsWith('.png')) return null;
      const values = file.name === 'right.png' ? [['march.speed', '-52.8%']] : [
        ['march.speed', '-51.1%'], ['production.oil', '550/h+420.333/h']];
      return CitySmartImport.observation([
        {label: screen.title.en, value: '', header: true},
        ...values.map(([id, value]) => ({label: labels[id], value, confidence: 98}))
      ]);
    };
    const observations = [...files].map(observation);
    return {observations, rejected: observations.map((o, index) => o ? null : {index}).filter(Boolean),
      rows: CitySmartImport.combine(observations)};
  }
};`;

(async () => {
  const port = 8700 + Math.floor(Math.random() * 400);
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'],
    {cwd: path.join(__dirname, '..'), stdio: 'ignore'});
  const origin = 'http://127.0.0.1:' + port;
  const browser = await ({chromium, webkit})[engine].launch();
  const errors = [];
  let screens = 0;
  try {
    await new Promise(resolve => setTimeout(resolve, 700));
    for (const lang of langs) {
      const context = await browser.newContext({viewport: {width: 320, height: 800}});
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === '/data/city-import-ocr.js') return route.fulfill({body: ocrStub, contentType: 'text/javascript'});
        return route.continue();
      });
      await context.addInitScript(lang => localStorage.setItem('aozHubManualLang', lang), lang);
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/index.html');
      await page.evaluate(() => { window.aozFinishSplash?.(); hubShow('city'); });
      const selector = page.locator('[data-city-screenshot]');
      const screenshot = name => ({name, mimeType: 'image/png', buffer: Buffer.from(name)});
      await selector.setInputFiles([screenshot('left.png'), screenshot('right.png'), screenshot('invalid.txt')]);
      const rows = page.locator('[data-city-ocr-stat]');
      await rows.nth(1).waitFor();
      assert.equal(await rows.count(), 2);
      const attrs = await page.evaluate(() => ({
        dir: document.documentElement.dir || 'ltr',
        choose: document.querySelector('[data-city-ocr-choose]').textContent,
        skipped: document.querySelector('.cpSmartOutput .warn').textContent,
        count: document.querySelector('.cpSmartStatus').textContent,
        expected: cityImportWords[lang()]
      }));
      assert.equal(attrs.dir, lang === 'ar' ? 'rtl' : 'ltr');
      assert.equal(attrs.choose, attrs.expected.choose);
      assert(attrs.skipped.includes(attrs.expected.ignored.split('{n}')[0]));
      assert(attrs.count.includes(attrs.expected.counts.split('{n}')[0]));
      const conflict = page.locator('[data-city-ocr-stat="march.speed"]');
      const check = conflict.locator('[data-city-ocr-include]');
      const field = conflict.locator('[data-city-ocr-value]');
      assert.equal(await check.isChecked(), false);
      assert.equal(await field.getAttribute('dir'), 'ltr');
      assert.equal(await field.inputValue(), '');
      for (const width of [320, 360, 390, 480, 600]) {
        await page.setViewportSize({width, height: 800});
        const over = await page.evaluate(() => {
          const section = document.querySelector('.cpSmart');
          return section.scrollWidth > section.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1;
        });
        assert(!over, lang + ' ' + width);
        screens++;
      }
      await field.fill('invalid');
      const save = page.locator('[data-city-ocr-apply]');
      assert.equal(await save.isDisabled(), true);
      await field.fill('-52.8%');
      await save.click();
      await page.locator('[data-city-ocr-updated]').waitFor();
      const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
      const first = await saved();
      assert.equal(first.profiles.global.systems.details.stats['march.speed'].value, '-52.8');
      assert.equal(first.profiles.global.systems.details.stats['production.oil'].bonus, '420.333');
      assert.equal(first.profiles.v3.systems, undefined);
      await page.reload();
      await page.evaluate(() => { window.aozFinishSplash?.(); hubShow('city'); });
      await page.locator('[data-city-ocr-updated]').waitFor();
      await selector.setInputFiles(screenshot('left.png'));
      await rows.nth(1).waitFor();
      if (lang === 'en') {
        // A newer tab write blocks both overwrite and undo from the stale page.
        await page.evaluate(key => {
          const value = JSON.parse(localStorage.getItem(key));
          value.profiles.global.stock[0] = '1144';
          localStorage.setItem(key, JSON.stringify(value));
        }, storageKey);
        await save.click();
        assert.equal((await saved()).profiles.global.stock[0], '1144');
        assert.equal((await saved()).profiles.global.systems.details.stats['march.speed'].value, '-52.8');
      } else {
        await save.click();
        const second = await saved();
        assert.equal(second.profiles.global.systems.details.stats['march.speed'].value, '-51.1');
        await page.locator('[data-city-ocr-undo]').click();
        await page.getByRole('button', {name: attrs.expected.undo, exact: true}).click();
        assert.deepEqual((await saved()).profiles.global.systems.details, first.profiles.global.systems.details);
      }
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({engine, uiLanguages: langs.length, mobileScreens: screens, ocrInput: 'controlled'}));
  } finally {
    await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
