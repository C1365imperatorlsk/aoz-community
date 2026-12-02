'use strict';
// UI scenarios use controlled OCR results. Actual-image accuracy is measured separately.
const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');
const engine = process.env.AOZ_TEST_ENGINE || 'chromium';
assert(['chromium', 'webkit'].includes(engine));
const {spawn} = require('node:child_process');
const path = require('node:path');

// A newly added application language must automatically enter the browser matrix.
const fs = require('node:fs'), vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const langs = vm.runInNewContext(html.match(/const hubSupportedLanguages=(\[[^\]]+\]);/)[1]);
const storageKey = 'aozMyCity_v1';
const videoStub = `const CityVideoImport = {limits:{bytes:150*1024*1024}, async importDetails(file,options){\n  if(file.name==='bad.mp4') throw Error('video-duration');\n  if(file.name==='cancel.mp4') { await new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('Cancelled','AbortError')),{once:true})); }\n  options.onProgress({phase:'sample',done:1,total:2});\n  options.onProgress({phase:'ocr',done:1,total:2});\n  const s=CityImportDetails; const code=file.name==='arabic.mp4'?'ar':'en'; const obs=CitySmartImport.observation([{label:s.title[code],value:'',header:true},{label:s.stats.find(x=>x.id==='march.speed').labels[code],value:'-32.5%',confidence:98},{label:s.stats.find(x=>x.id==='hospital.capacity').labels[code],value:'+999',confidence:98}],code);\n  const rows=CitySmartImport.combineVideo([obs]);\n  if(code==='ar')rows.forEach(row=>row.review=false);\n  return {rows,observations:[obs],rejected:[{index:0}],video:{missingIds:s.stats.filter(x=>x.id!=='march.speed').map(x=>x.id),truncated:false},retryError:false};\n}};`;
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
  let screens = 0, videoScreens = 0;
  try {
    await new Promise(resolve => setTimeout(resolve, 700));
    for (const lang of langs) {
      const context = await browser.newContext({viewport: {width: 320, height: 800}});
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === '/data/city-video-import.js') return route.fulfill({body: videoStub, contentType: 'text/javascript'});
        if (url.pathname === '/data/city-import-ocr.js') return route.fulfill({body: ocrStub, contentType: 'text/javascript'});
        return route.continue();
      });
      await context.addInitScript(lang => {localStorage.setItem('aozHubManualLang', lang);localStorage.setItem('aoz.tactical.home.v1',JSON.stringify({pins:['city']}));}, lang);
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/index.html');
      await page.evaluate(() => {window.aozFinishSplash?.();hubShow('home');});
      const beta=await page.evaluate(()=>cityVideoWords[lang()].beta);
      const tileBadge=page.locator('.at-tile [data-city-beta="tile"]:visible').first();
      const navBadge=page.locator('.at-nav [data-city-beta="nav"]');
      await tileBadge.waitFor();await navBadge.waitFor();
      assert.equal(await tileBadge.textContent(),beta);
      assert.equal(await navBadge.textContent(),beta);
      for(const badge of [tileBadge,navBadge]){
        const fits=await badge.evaluate(el=>{
          const a=el.getBoundingClientRect(),b=el.closest('button').getBoundingClientRect();
          return a.width>0&&a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
        });
        assert(fits,lang+' beta badge bounds');
      }
      // Language switching must update both badges without a page reload.
      const alternate=lang==='ru'?'en':'ru';
      await page.evaluate(code=>{const select=document.getElementById('lang');select.value=code;select.dispatchEvent(new Event('change',{bubbles:true}));},alternate);
      const changedBeta=await page.evaluate(()=>cityVideoWords[lang()].beta);
      assert.equal(await page.evaluate(()=>lang()),alternate);
      assert.equal(await tileBadge.textContent(),changedBeta);
      assert.equal(await navBadge.textContent(),changedBeta);
      await page.evaluate(code=>{const select=document.getElementById('lang');select.value=code;select.dispatchEvent(new Event('change',{bubbles:true}));},lang);
      assert.equal(await tileBadge.textContent(),beta);
      assert.equal(await navBadge.textContent(),beta);
      await page.evaluate(() => hubShow('city'));
      const selector = page.locator('[data-city-screenshot]');
      const screenshot = name => ({name, mimeType: 'image/png', buffer: Buffer.from(name)});
      await selector.setInputFiles([screenshot('left.png'), screenshot('right.png'), screenshot('invalid.txt')]);
      const rows = page.locator('[data-city-ocr-stat]');
      await rows.nth(1).waitFor();
      assert.equal(await rows.count(), 2);
      const attrs = await page.evaluate(() => ({
        language: lang(),
        expectedDirection: CityImportDetails.profile(lang()).direction,
        dir: document.documentElement.dir || 'ltr',
        choose: document.querySelector('[data-city-ocr-choose]').textContent,
        skipped: document.querySelector('.cpSmartOutput .warn').textContent,
        count: document.querySelector('.cpSmartStatus').textContent,
        expected: cityImportWords[lang()]
      }));
      assert.equal(attrs.language, lang);
      assert.equal(attrs.dir, attrs.expectedDirection);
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
      // Reload to obtain the current profile after a stale-write scenario.
      await page.reload();
      await page.evaluate(() => { window.aozFinishSplash?.(); hubShow('city'); });
      const videoSelector=page.locator('[data-city-video]');
      const videoChoose=page.locator('[data-city-video-choose]');
      const clip=name=>({name,mimeType:'video/mp4',buffer:Buffer.from(name)});
      const videoWords=await page.evaluate(()=>cityVideoWords[lang()]);
      assert.equal(await videoChoose.textContent(),videoWords.choose);
      assert.equal(await videoSelector.count(),1);
      await videoSelector.setInputFiles(clip('bad.mp4'));
      await page.waitForFunction(expected=>document.querySelector('.cpSmartStatus').textContent===expected,videoWords.size);
      await videoSelector.setInputFiles(clip('cancel.mp4'));
      await page.waitForFunction(()=>document.querySelector('[data-city-video-choose]').disabled);
      await page.locator('.cpSmartOutput button').first().click();
      assert.equal(await videoChoose.isDisabled(),false);
      const beforeVideo=await saved();
      await videoSelector.setInputFiles(clip('good.mp4'));
      const videoRow=page.locator('[data-city-ocr-stat="march.speed"]');
      await videoRow.waitFor();
      assert.equal(await page.locator('[data-city-arabic-beta]').count(),0);
      assert.equal(await videoRow.locator('[data-city-ocr-include]').isChecked(),false);
      const partial=page.locator('[data-city-ocr-stat="hospital.capacity"]');
      await partial.waitFor();
      for (const width of [320, 360, 390, 480, 600]) {
        await page.setViewportSize({width,height:800});
        const over = await page.evaluate(() => {
          const section = document.querySelector('.cpSmart');
          return section.scrollWidth > section.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1;
        });
        assert(!over, lang + ' video ' + width);
        videoScreens++;
      }
      await partial.locator('[data-city-ocr-include]').check();
      assert.equal(await save.isDisabled(),true);
      await partial.locator('[data-city-ocr-include]').uncheck();
      assert.equal(await save.isDisabled(),true);
      await videoRow.locator('[data-city-ocr-include]').check();
      await save.click();
      await page.locator('[data-city-ocr-updated]').waitFor();
      const afterVideo=await saved();
      assert.equal(afterVideo.profiles.global.systems.details.stats['march.speed'].value,'-32.5');
      assert.deepEqual(afterVideo.profiles.global.systems.details.stats['production.oil'],beforeVideo.profiles.global.systems.details.stats['production.oil']);
      assert.equal(afterVideo.profiles.global.systems.details.stats['hospital.capacity'],undefined);
      assert.deepEqual(afterVideo.profiles.v3,beforeVideo.profiles.v3);
      await videoSelector.setInputFiles(clip('arabic.mp4'));
      await page.locator('[data-city-arabic-beta]').waitFor();
      assert.equal(await page.locator('[data-city-arabic-beta]').textContent(),videoWords.arabicBetaReview);
      assert.equal(await videoRow.locator('[data-city-ocr-include]').isChecked(),false);
      assert.equal(await partial.locator('[data-city-ocr-include]').isChecked(),false);
      assert.equal(await save.isDisabled(),true);
      assert.deepEqual(await saved(),afterVideo);
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({engine, uiLanguages: langs.length, mobileScreens: screens, videoScreens, ocrInput: 'controlled'}));
  } finally {
    await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
