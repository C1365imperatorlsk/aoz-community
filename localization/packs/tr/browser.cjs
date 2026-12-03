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
  const page = await browser.newPage({ locale: lang, viewport: { width: 390, height: 780 } });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const name = path.join(root, url.pathname);
    if (!fs.existsSync(name)) return route.fulfill({ status: 404, body: '' });
    if (url.pathname === '/data/hub-locales.js') {
      const source = fs.readFileSync(name, 'utf8').split('\n').map(line =>
        line.includes("['" + lang + "',") ? line.replace('false]', 'true]') : line
      ).join('\n');
      return route.fulfill({ body: source, contentType: 'application/javascript' });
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
    console.log('Artifact page, sets tab, and privacy language switching passed for tr, pl, ms and id.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
