'use strict';
// Chromium check of "My city" data safety on the real page, plus a navigation sweep of every hub screen.
// Usage: node tests/city-profile-browser.test.js [screenshotDir]. Requires the preinstalled Playwright.
const {chromium} = require('playwright');
const {spawn} = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const shots = process.argv[2];
const port = 8000 + Math.floor(Math.random() * 900);
const KEY = 'aozMyCity_v1', BACKUP = 'aozMyCity_v1_backups';
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const equal = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {cwd: root, stdio: 'ignore'});
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  const errors = [];
  try {
    const valid = await (async () => {
      const page = await browser.newPage();
      await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
      await page.goto(`http://127.0.0.1:${port}/index.html`);
      const v = await page.evaluate(() => { const d = CityProfile.empty(db.names); d.profiles.global.levels.main = 30; d.profiles.global.target = 31; d.profiles.global.stock[0] = '1000'; return JSON.stringify(d); });
      await page.close(); return v;
    })();
    const languages = ['ru', 'en', 'es', 'vi', 'ar', 'zh', 'hr', 'it', 'pt'];
    async function open(lang, storage, {denyStorage = false, width = 390} = {}) {
      const context = await browser.newContext({viewport: {width, height: 860}, deviceScaleFactor: 1});
      await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
      await context.addInitScript(([lang, storage, deny]) => {
        try { if (sessionStorage.getItem('seeded')) throw 0; sessionStorage.setItem('seeded', '1'); localStorage.clear(); localStorage.setItem('aozHubManualLang', lang); localStorage.setItem('aozHubLang', lang); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); } catch {}
        if (deny) {
          const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
          Storage.prototype.getItem = function (k) { if (String(k).startsWith('aozMyCity')) throw new DOMException('denied', 'SecurityError'); return get.call(this, k); };
          Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('aozMyCity')) throw new DOMException('denied', 'SecurityError'); return set.call(this, k, v); };
        }
      }, [lang, storage, denyStorage]);
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(lang + ': ' + e.message));
      await page.goto(`http://127.0.0.1:${port}/index.html`);
      await page.waitForFunction(() => typeof hubShow === 'function' && hubScreens.city);
      await page.evaluate(() => { window.aozFinishSplash?.(); hubShow('city'); });
      return {page, context};
    }
    const words = lang => page0.evaluate(l => cityProfileWords[l], lang);
    const page0 = (await open('en', {})).page;
    const stored = page => page.evaluate(([k, b]) => [localStorage.getItem(k), localStorage.getItem(b)], [KEY, BACKUP]);
    const statusText = page => page.locator('#hubCity .cpStatus').innerText();
    for (const lang of languages) {
      const w = await words(lang);
      // Valid profile: loads, edit is saved.
      let {page, context} = await open(lang, {[KEY]: valid});
      equal(await statusText(page), w.saved);
      equal(await page.evaluate(() => document.documentElement.dir || 'ltr'), lang === 'ar' ? 'rtl' : 'ltr', 'direction ' + lang);
      if (lang === 'ar') equal(await page.locator('#hubCity .cpPanel').evaluate(e => getComputedStyle(e).direction), 'rtl');
      ok((await page.locator('#hubCity h2').innerText()).length > 0);
      await page.locator('#hubCity [data-city-stock="1"]').fill('250');
      equal(JSON.parse((await stored(page))[0]).profiles.global.stock[1], '250');
      await context.close();
      // Damaged profile: nothing is written until the player chooses; continuing keeps the original.
      ({page, context} = await open(lang, {[KEY]: '{"format":"aoz-city-profile",'}));
      equal(await statusText(page), w.loadError);
      ok(await page.locator('#hubCity .cpRecovery').isVisible(), 'recovery panel ' + lang);
      await page.locator('#hubCity [data-city-stock="0"]').fill('5');
      await page.locator('#hubCity [data-city-field="main"]').selectOption('20');
      equal(await stored(page), ['{"format":"aoz-city-profile",', null], 'blocked writes ' + lang);
      if (shots) await page.screenshot({path: path.join(shots, `recovery-${lang}.png`), fullPage: false});
      const download = page.waitForEvent('download');
      await page.getByRole('button', {name: w.downloadOriginal}).click();
      ok((await download).suggestedFilename().includes('original'));
      await page.getByRole('button', {name: w.resume}).click();
      equal(await statusText(page), w.saved);
      const [, backups] = await stored(page);
      equal(JSON.parse(backups).items[0].raw, '{"format":"aoz-city-profile",');
      // Reload: the new profile is valid and the previous copy can be offered.
      await page.reload(); await page.evaluate(() => { window.aozFinishSplash?.(); hubShow('city'); });
      equal(await statusText(page), w.saved);
      await page.locator('#hubCity .cpTransfer summary').click();
      ok(await page.getByRole('button', {name: w.restorePrevious}).isVisible());
      await context.close();
      // Profile from a newer version: read-only.
      const newer = JSON.stringify({...JSON.parse(valid), schema: 2});
      ({page, context} = await open(lang, {[KEY]: newer}));
      equal(await statusText(page), w.newer);
      await page.locator('#hubCity [data-city-stock="2"]').fill('9');
      equal((await stored(page))[0], newer);
      await context.close();
      // New building fields: upgraded, values kept, copy kept on first save.
      const older = JSON.parse(valid); delete older.profiles.global.levels.core; delete older.profiles.v3.levels.core;
      ({page, context} = await open(lang, {[KEY]: JSON.stringify(older)}));
      equal(await statusText(page), w.upgraded);
      await page.locator('#hubCity [data-city-stock="3"]').fill('3');
      const [now, copy] = await stored(page);
      equal(JSON.parse(now).profiles.global.stock[0], '1000'); equal(JSON.parse(copy).items[0].raw, JSON.stringify(older));
      await context.close();
      // Storage unavailable.
      ({page, context} = await open(lang, {}, {denyStorage: true}));
      equal(await statusText(page), w.storageError);
      await context.close();
      // Manual language switch re-renders the section.
      ({page, context} = await open(lang, {[KEY]: valid}));
      const next = languages[(languages.indexOf(lang) + 1) % languages.length];
      await page.evaluate(l => { const s = document.getElementById('lang'); s.value = l; s.onchange(); }, next);
      equal(await page.locator('#hubCity h2').innerText(), (await words(next)).title);
      equal(await statusText(page), (await words(next)).saved);
      await context.close();
    }
    // Navigation sweep: every hub screen opens without script errors in all languages.
    let screens = 0;
    for (const lang of languages) {
      const {page, context} = await open(lang, {[KEY]: valid}, {width: 1280});
      const keys = await page.evaluate(() => Object.keys(hubScreens));
      for (const key of keys) {
        if (key === 'combatRef') {
          // A reference only has content after a search result has been selected.
          const search = page.locator('.at-searchline input');
          await search.focus();
          await page.waitForFunction(() => typeof AOZEffectSearch !== 'undefined' && typeof AOZCombatModeRows !== 'undefined');
          const title = await page.evaluate(l => AOZEffectSearch.additional(l,{sources:true})
            .find(x => x.k === 'combatRef' && x.modeScope && x.option.reference.title).title, lang);
          await search.fill(title);
          await page.locator('.at-result-item').filter({hasText:title}).first().click();
        } else {
          await page.evaluate(k => hubShow(k, false), key);
        }
        const visible = await page.waitForFunction(k => { const el = document.getElementById(hubScreens[k]); return !!el && !el.hidden && (el.textContent.trim().length > 0 || !!el.querySelector('iframe')); }, key, {timeout:5000}).then(()=>true,()=>false);
        ok(visible, `screen ${key} ${lang}`); screens++;
      }
      const tile = await page.evaluate(() => [...document.querySelectorAll('.hubtile')].map(t => t.textContent.trim()).join('|'));
      ok(tile.includes((await words(lang)).title), 'city tile localized ' + lang);
      await context.close();
    }
    equal(errors, [], 'no page errors');
    console.log(JSON.stringify({checks, languages: languages.length, screens}));
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
