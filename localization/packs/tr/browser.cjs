'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const root = path.resolve(__dirname, '../../..');
const origin = 'http://aoz.test';

async function check(browser, lang) {
  const pack = require('../' + lang + '/messages.json');
  const labels = Object.fromEntries(Object.entries(pack['collections/artifacts-locales.mjs']).map(
    ([anchor, text]) => [anchor.slice('words.'.length), text]
  ));
  const page = await browser.newPage({ locale: 'en', viewport: { width: 390, height: 780 } });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/test-picker') {
      const html = '<!doctype html><meta charset="utf-8"><main><header id="host"></header><input id="state" value="en"></main>' +
        '<script src="/data/hub-locales.js"></script><script src="/data/language-picker.js"></script>' +
        '<script>HubLanguagePicker.install({host:document.getElementById("host"),state:document.getElementById("state")});</script>';
      return route.fulfill({body: html, contentType: 'text/html'});
    }
    const name = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
    if (!fs.existsSync(name)) return route.fulfill({ status: 404, body: '' });
    if (url.pathname === '/data/hub-locales.js') {
      const source = fs.readFileSync(name, 'utf8').split('\n').map(line =>
        line.includes("['" + lang + "',") ? line.replace('false]', 'true]') : line
      ).join('\n');
      return route.fulfill({ body: source, contentType: 'application/javascript' });
    }
    if (url.pathname === '/data/language-picker.js') {
      const words = Object.fromEntries(Object.entries(pack['data/language-picker.js']).map(
        ([anchor, text]) => [anchor.split('.').pop(), text]
      ));
      const source = fs.readFileSync(name, 'utf8').replace('  function install(', () =>
        '  words[' + JSON.stringify(lang) + ']=' + JSON.stringify(words) + ';\n  function install(');
      return route.fulfill({body: source, contentType: 'application/javascript'});
    }
    if (url.pathname === '/privacy.html') {
      const dictionary = pack['privacy.html'];
      const sections = Array.from({length: 13}, (_, i) => dictionary['script1::data[' + i + ']']);
      const city = dictionary['script1::cityPrivacy'];
      const inject = 'data[' + JSON.stringify(lang) + ']=' + JSON.stringify(sections) +
        ';cityPrivacy[' + JSON.stringify(lang) + ']=' + JSON.stringify(city) +
        ';selectForTest.add(new Option(' + JSON.stringify(lang) + ',' + JSON.stringify(lang) + '));';
      const source = fs.readFileSync(name, 'utf8').replace('const sel=document.getElementById', () =>
        "const selectForTest=document.getElementById('language');" + inject + 'const sel=document.getElementById'
      ).replace("k==='zh-hans'?'应用语言':'Language'", expression =>
        'k===' + JSON.stringify(lang) + '?' + JSON.stringify(dictionary['#language@aria-label']) + ':(' + expression + ')'
      );
      return route.fulfill({ body: source, contentType: 'text/html' });
    }
    if (url.pathname === '/collections/artifacts-locales.mjs') {
      const source = fs.readFileSync(name, 'utf8') + '\nwords[' + JSON.stringify(lang) + ']=' + JSON.stringify(labels);
      return route.fulfill({ body: source, contentType: 'application/javascript' });
    }
    return route.fulfill({ path: name, contentType: /\.m?js$/.test(name) ? 'application/javascript' : undefined });
  });
  try {
    await page.goto(origin + '/');
    const bindings = require('./hub-bindings.json');
    const shell = Object.fromEntries(Object.entries(bindings).map(([key, [file, anchor]]) => {
      assert.equal(typeof pack[file][anchor], 'string', file + ' ' + anchor);
      return [key, pack[file][anchor]];
    }));
    const observedKeys = await page.evaluate(() => Object.keys(hubCopy.en).sort());
    assert.deepEqual(Object.keys(shell).sort(), observedKeys);
    // Run the live renderer with the draft dictionary in the active test slot.
    await page.evaluate(dictionary => {
      Object.assign(hubCopy.en, dictionary);
      hubLabels();
    }, shell);
    assert.equal(await page.locator('#hubHome [data-ui=hero]').textContent(), shell.hero);
    assert.equal(await page.locator('[data-ui=downloadWarning]').textContent(), shell.downloadWarning);
    const cityWords = Object.fromEntries(Object.entries(pack['data/city-profile-locales.js'])
      .filter(([key]) => key.startsWith('cityProfileWords.'))
      .map(([key, text]) => [key.slice('cityProfileWords.'.length), text]));
    await page.evaluate(words => {
      Object.assign(cityProfileWords[lang()] || cityProfileWords.en, words);
      hubLabels();
    }, cityWords);
    assert.equal(await page.locator('#hubCity .cpHint').allTextContents()
      .then(hints => hints.includes(cityWords.stockHint)), true);
    const broadcast = Array.from({length: 44}, (_, i) => pack['index.html']['script3::ntWords[' + i + ']']);
    await page.evaluate(words => {
      ntWords[lang()] = words;
      ntHistory = [{id: 'fixture', category: 'global', promo_code: 'TEST', status: 'queued',
        total: 2, sent: 0, pending: 1, failed: 0, skipped: 0, uncertain: 1, sending: 0}];
      ntLabels();
      ntRenderAdmin();
    }, broadcast);
    assert.equal(await page.locator('#ntBatchHint').textContent(), broadcast[22]);
    assert.equal(await page.locator('#ntHistory button').textContent(), broadcast[23]);
    const confirmation = page.waitForEvent('dialog').then(async dialog => {
      const text = dialog.message();
      await dialog.dismiss();
      return text;
    });
    await page.locator('#ntHistory button').evaluate(button => button.click());
    assert.equal(await confirmation, broadcast[25]);
    await page.goto(origin + '/test-picker');
    const toggle = page.locator('#hubLanguageToggle');
    await toggle.click();
    await page.locator('[role=option][data-language=' + lang + ']').click();
    assert.equal(await page.locator('#state').inputValue(), lang);
    const picker = pack['data/language-picker.js'];
    const label = await toggle.getAttribute('aria-label');
    assert.ok(label.startsWith(picker['HubLanguagePicker.words.change']), lang + ' ' + label);
    await toggle.press('ArrowDown');
    const panel = page.getByRole('dialog', {name: picker['HubLanguagePicker.words.title']});
    await panel.getByRole('button', {name: picker['HubLanguagePicker.words.close']}).waitFor();
    assert.equal(await panel.getAttribute('lang'), lang);
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await page.goto(origin + '/collections/artifacts.html?lang=' + lang);
    await page.getByRole('heading', { level: 1, name: labels.title, exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    await page.getByRole('button', { name: labels.sets, exact: true }).first().click();
    assert.equal(await page.locator('#art-panel').innerText().then(s => s.trim().length > 0), true);
    await page.goto(origin + '/privacy.html?lang=' + lang);
    const privacy = pack['privacy.html'];
    await page.getByRole('heading', {name: privacy['script1::data[0]'], exact: true}).waitFor();
    await page.getByText(privacy['script1::cityPrivacy'], {exact: true}).waitFor();
    assert.equal(await page.locator('#language').getAttribute('aria-label'), privacy['#language@aria-label']);
    await page.locator('#language').selectOption('en');
    await page.getByRole('heading', {name: 'Privacy policy', exact: true}).waitFor();
    await page.locator('#language').selectOption(lang);
    await page.getByRole('heading', {name: privacy['script1::data[1]'], exact: true}).waitFor();
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.AOZ_CHROMIUM, args: ['--no-sandbox'] });
  try {
    for (const lang of ['tr','pl','ms','id']) await check(browser, lang);
    console.log('Hub shell, accessible language picker, artifact page, sets tab, and privacy language switching passed for tr, pl, ms and id.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
