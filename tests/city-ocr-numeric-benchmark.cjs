'use strict';
// Synthetic images only. No player data or external recognition service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {chromium} = require('playwright');
const {createWorker} = require('tesseract.js');
const root = path.join(__dirname, '..');
const context = vm.createContext({});
for (const file of ['city-import-details.js', 'city-import-core.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'data', file), 'utf8'), context);
}
const read = vm.runInContext('CitySmartImport.readValue', context);
const samples = ['+24.5%', '+8.125%', '+9.4%', '+123.4%', '-56.7%', '+987.6%'];
const eastern = text => text.replace(/[0-9]/g, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)])
  .replace('.', '٫').replace('%', '٪');
const allowed = '0123456789٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹+−-.,٫٬%٪()/ ';
async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aoz-numbers-'));
  let browser;
  try {
    for (const code of ['ara', 'eng', 'fas']) {
      const file = path.join(root, 'node_modules', '@tesseract.js-data', code, '4.0.0_best_int', code + '.traineddata.gz');
      fs.copyFileSync(file, path.join(temp, code + '.traineddata.gz'));
    }
    const cases = ['western', 'eastern'].flatMap(script => samples.map(text => ({
      script, text: script === 'eastern' ? eastern(text) : text, expected: read(text, 'percent', 'ar').entry.value
    })));
    assert.equal(cases.length, 12);
    browser = await chromium.launch();
    const page = await browser.newPage();
    const images = await page.evaluate(cases => cases.map(item => {
      const canvas = document.createElement('canvas');
      canvas.width = 440; canvas.height = 100;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#111'; ctx.font = '44px "DejaVu Sans", sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr';
      ctx.fillText(item.text, 28, 50);
      return canvas.toDataURL('image/png').split(',')[1];
    }), cases);
    await browser.close(); browser = null;
    const scores = [];
    for (const models of [['eng'], ['ara'], ['ara', 'eng'], ['fas'], ['fas', 'eng']]) {
      const worker = await createWorker(models, 1, {langPath: temp, cacheMethod: 'none'});
      try {
        for (const psm of ['7', '8']) {
          for (const whitelist of ['', allowed]) {
            await worker.setParameters({tessedit_pageseg_mode: psm, user_defined_dpi: '180',
              tessedit_char_whitelist: whitelist});
            const result = {models: models.join('+'), psm, whitelist: Boolean(whitelist),
              western: {correct: 0, wrong: 0, unreadable: 0}, eastern: {correct: 0, wrong: 0, unreadable: 0}};
            for (const [index, item] of cases.entries()) {
              const {data} = await worker.recognize(Buffer.from(images[index], 'base64'));
              const raw = data.text.trim();
              const parsed = read(raw, 'percent', 'ar', true)?.entry;
              const category = !parsed ? 'unreadable' : parsed.value === item.expected ? 'correct' : 'wrong';
              result[item.script][category]++;
              console.log(JSON.stringify({models: result.models, psm, whitelist: result.whitelist, script: item.script,
                expected: item.expected, recognized: raw, parsed: parsed?.value ?? null, category}));
            }
            scores.push(result);
            console.log('OCR_SCORE ' + JSON.stringify(result));
          }
        }
      } finally { await worker.terminate(); }
    }
    assert.equal(scores.length, 20);
    console.log('OCR_BENCHMARK_COMPLETE');
    // Diagnostic only: a completed experiment is not an accuracy acceptance test.
  } finally {
    if (browser) await browser.close();
    fs.rmSync(temp, {recursive: true, force: true});
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
