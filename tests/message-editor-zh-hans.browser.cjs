'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const files = ['message-editor-core.js', 'message-editor-locales.js', 'message-editor-tools.js', 'message-editor.js'];
const origin = 'http://aoz-editor.test';
const fixture = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<main><div id="hubBuild"></div></main>
${files.map(file => `<script src="/${file}"></script>`).join('\n')}
<script>
  let currentLanguage = 'zh-hans';
  const lang = () => currentLanguage, $ = id => document.getElementById(id);
  const hubScreens = {}, hubIcons = {}, hubCopy = {}, hubCalcs = [];
  const hubTiles = () => {}, analyticsCapture = () => {};
  let hubLabels = () => {};
  window.changeLanguage = key => { currentLanguage = key; hubLabels(); };
  installMessageEditor();
  $('hubEditor').hidden = false;
</script>`;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.AOZ_CHROMIUM, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 720 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: fixture });
      const file = url.pathname.slice(1);
      if (!files.includes(file)) return route.fulfill({ status: 404 });
      return route.fulfill({
        contentType: 'application/javascript',
        body: fs.readFileSync(path.join(__dirname, '..', 'data', file), 'utf8')
      });
    });
    await page.goto(origin);
    const title = page.locator('#hubEditor h2');
    const input = page.locator('#edText');
    assert.equal(await title.textContent(), '消息编辑器');
    assert.equal(await page.locator('#edDestination strong').first().textContent(), '私聊');
    assert.equal(await page.locator('#edBudget').getAttribute('aria-label'), '上限（按 UTF-16 代码单元计）');
    await page.locator('#edBuiltins button').first().evaluate(button => button.click());
    assert.match(await input.inputValue(), /联盟集结\n.*20:00/);
    await page.locator('#edNew').click();
    await input.fill('字'.repeat(481));
    await page.locator('#edSplit').click();
    assert.equal(await page.locator('[data-part="1"] textarea').getAttribute('aria-label'), '第 1 段，共 2 段');
    assert.equal(await page.locator('[data-part="1"] textarea').inputValue(), '字'.repeat(480));
    assert.equal(await page.locator('[data-part="2"] textarea').inputValue(), '字');
    await page.evaluate(() => window.changeLanguage('en'));
    assert.equal(await title.textContent(), 'Message editor');
    assert.equal(await page.locator('#edDestination strong').first().textContent(), 'Private chat');
    assert.equal(await page.locator('.edxSimplify button').getAttribute('aria-label'), 'Simplify gradient');
    await page.evaluate(() => window.changeLanguage('zh-hans'));
    assert.equal(await title.textContent(), '消息编辑器');
    assert.equal(await input.inputValue(), '字'.repeat(481));
    assert.equal(await page.locator('.edxSimplify button').getAttribute('aria-label'), '简化渐变');
    assert.deepEqual(errors, []);
    console.log('Simplified Chinese editor: base, extras, templates, split and live language switch passed in isolated Chromium fixture.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
