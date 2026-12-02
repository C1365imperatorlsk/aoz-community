'use strict';
// Private fixture acceptance. Run locally with a manifest outside the repository.
// No screenshots or fixture values are written to the repository or sent off-device.
// Manifest: {"language":"ru","files":["a.png", "b.png"],"expected":{"march.speed":"+24.5%"}}
// Video manifest: {"language":"ru","video":"recording.mp4","complete":true,"expected":{...}}
// Optional "complete": true requires the entire known Details dictionary.
// AOZ_SCREEN_GATE=0 disables visual priority for a baseline video comparison.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const {chromium, webkit} = require('playwright');
const root = path.join(__dirname, '..');
const context = vm.createContext({});
const scripts = ['city-import-details.js', 'city-import-core.js', 'city-import-ocr.js', 'city-video-import.js'];
for (const file of scripts.slice(0, 2)) {
  vm.runInContext(fs.readFileSync(path.join(root, 'data', file), 'utf8'), context);
}
const details = vm.runInContext('CityImportDetails', context);
const parse = vm.runInContext('CitySmartImport.readValue', context);
const same = vm.runInContext('CitySmartImport.sameValue', context);
const manifestFile = process.argv[2];
const engine = process.env.AOZ_TEST_ENGINE || 'chromium';
const allEngines = {chromium, webkit};
const vendorPrefix = '/assets/city-import-ocr/';
const nodeModules = path.join(root, 'node_modules');
const html = '<!doctype html><meta charset="utf-8"><script src="/data/city-import-details.js"></script><script src="/data/city-import-core.js"></script><script src="/data/city-import-ocr.js" data-local-ocr></script><script src="/data/city-video-import.js"></script><input type="file" id="fixture">';
const mime = name => name.endsWith('.wasm') ? 'application/wasm' :
  name.endsWith('.js') ? 'application/javascript' : 'application/octet-stream';
// Classify differences without disclosing the actual reference or OCR value.
function differenceType(expected, actual) {
  if (!actual) return 'missing-component';
  if (expected === actual) return 'same';
  if (!/^-?\d+(?:\.\d+)?$/.test(expected) || !/^-?\d+(?:\.\d+)?$/.test(actual)) return 'other';
  if (Number(expected) === Number(actual)) return 'equivalent-number';
  const a=expected.replace(/^-/,''),b=actual.replace(/^-/, '');
  if(a===b&&expected.startsWith('-')!==actual.startsWith('-'))return 'sign';
  if(a.replace('.','')===b.replace('.',''))return 'decimal-position';
  const x=a.replace('.',''),y=b.replace('.','');
  if(x.length===y.length&&[...x].filter((c,i)=>c!==y[i]).length===1)return 'one-digit-substitution';
  const oneDeletion=(long,short)=>long.length===short.length+1&&
    [...long].some((_,i)=>long.slice(0,i)+long.slice(i+1)===short);
  if(oneDeletion(x,y))return 'one-digit-missing';
  if(oneDeletion(y,x))return 'one-digit-extra';
  return 'other';
}
for(const [expected,actual,kind] of [['-42.5','42.5','sign'],['42.5','425','decimal-position'],
  ['42.5','43.5','one-digit-substitution'],['42.5','4.5','one-digit-missing'],
  ['42.5','412.5','one-digit-extra'],['42.5',undefined,'missing-component'],
  ['0','-0','equivalent-number']])assert.equal(differenceType(expected,actual),kind);
async function main() {
  assert(allEngines[engine], 'Unsupported browser');
  assert(manifestFile, 'Pass a private screenshot manifest path');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  assert(details.languages.includes(manifest.language), 'Unsupported fixture language');
  const videoMode = typeof manifest.video === 'string' && manifest.video.length > 0;
  assert(videoMode ? manifest.files === undefined : Array.isArray(manifest.files) && manifest.files.length >= 1 && manifest.files.length <= 8);
  assert(manifest.expected && typeof manifest.expected === 'object' && !Array.isArray(manifest.expected));
  const stats = new Map(details.stats.map(stat => [stat.id, stat]));
  const expected = Object.entries(manifest.expected).map(([id, raw]) => {
    assert(stats.has(id), 'Unknown characteristic ID: ' + id);
    const value = parse(raw, stats.get(id).unit, manifest.language);
    assert(value, 'Invalid reference value for ' + id);
    return [id, value.entry];
  });
  assert(expected.length, 'Empty reference');
  if (manifest.complete) assert.equal(expected.length, stats.size, 'Incomplete full reference');
  const dir = path.dirname(path.resolve(manifestFile));
  const videoPath = videoMode ? path.resolve(dir, manifest.video) : null;
  if (videoPath) { const size = fs.statSync(videoPath).size; assert(size > 0 && size <= 150*1024*1024); }
  const pictures = (manifest.files || []).map(name => {
    assert(typeof name === 'string');
    const file = path.resolve(dir, name);
    const buffer = fs.readFileSync(file);
    assert(buffer.length > 0 && buffer.length <= 12 * 1024 * 1024);
    return {name: path.basename(name), bytes: buffer.toString('base64')};
  });
  const allowedModels = new Set(Object.values(details.model));
  const serve = (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const name = url.pathname;
    let file;
    if (name === '/') {
      res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
      res.end(html); return;
    }
    if (scripts.some(script => name === '/data/' + script)) file = path.join(root, name.slice(1));
    else if (name.startsWith(vendorPrefix)) {
      const asset = name.slice(vendorPrefix.length);
      if (['tesseract.min.js', 'worker.min.js'].includes(asset))
        file = path.join(nodeModules, 'tesseract.js', 'dist', asset);
      else if (/^tesseract-core(?:-simd)?(?:-lstm)?\.wasm(?:\.js)?$/.test(asset))
        file = path.join(nodeModules, 'tesseract.js-core', asset);
      else {
        const match = /^models\/([a-z_]+)\.traineddata\.gz$/.exec(asset);
        if (match && allowedModels.has(match[1])) {
          const code = match[1];
          file = path.join(nodeModules, '@tesseract.js-data', code, '4.0.0_best_int', code + '.traineddata.gz');
        }
      }
    }
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'content-type': mime(file), 'cache-control': 'no-store'});
    fs.createReadStream(file).pipe(res);
  };
  const server = http.createServer(serve);
  let browser;
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await allEngines[engine].launch();
    const browserContext = await browser.newContext({serviceWorkers: 'block'});
    await browserContext.route('**/*', route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await browserContext.newPage();
    await page.goto(origin);
    if (videoPath) await page.locator('#fixture').setInputFiles(videoPath);
    const result = await page.evaluate(async ({pictures, preferred, videoMode, screenGate, parallelWorkers, experimentalLineRecovery}) => {
      const files = pictures.map(p => new File([Uint8Array.from(atob(p.bytes), c => c.charCodeAt(0))], p.name));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 360000);
      try {
        const started = performance.now();
        const scan = videoMode
          ? await CityVideoImport.importDetails(document.querySelector('#fixture').files[0], {preferred, signal: controller.signal, screenGate, parallelWorkers, experimentalLineRecovery})
          : await CityImportOCR.scan(files, {preferred, signal: controller.signal});
        const evidence = {};
        for (const image of scan.observations || []) for (const row of image?.found || []) {
          const item = evidence[row.stat.id] ||= {labels:0,exact:0,values:0,originalStrong:0,signless:0,explicitSign:0,recovered:0};
          item.labels++;
          if(row.score===1)item.exact++;
          if(row.entry)item.values++;
          if(row.videoEvidence===true)item.originalStrong++;
          if(row.entry&&typeof row.raw==='string'){
            if(/^[+＋−–-]/u.test(row.raw.trim()))item.explicitSign++;else item.signless++;
          }
          if(row.numericRetry)item.recovered++;
        }
        return {evidence, elapsedMs: Math.round(performance.now()-started), rejected: scan.rejected.length,
          video: scan.video, metrics: scan.metrics, retryError: scan.retryError, rows: scan.rows.map(row => ({
          id: row.stat.id, review: row.review, conflict: row.conflict,
          entries: row.readings.map(reading => reading.entry).filter(Boolean)
        }))};
      } finally { clearTimeout(timer); }
    }, {pictures, preferred: manifest.language, videoMode, screenGate: process.env.AOZ_SCREEN_GATE !== '0', parallelWorkers: process.env.AOZ_PARALLEL_WORKERS === '2' ? 2 : 1, experimentalLineRecovery: process.env.AOZ_EXPERIMENTAL_LINE_RECOVERY === '1'});
    const rows = new Map(result.rows.map(row => [row.id, row]));
    const counts = {correct: 0, reviewCorrect: 0, wrong: 0, wrongAuto: 0, missing: 0, alternatives: 0, unexpected: 0};
    // Only public characteristic IDs and failure categories are reported.
    // Never log raw OCR text, expected values, or recognized player values.
    const issues=[];
    for (const [id, value] of expected) {
      const row = rows.get(id);
      if (!row?.entries.length) {counts.missing++;issues.push({id,kind:'missing',evidence:result.evidence[id]||{labels:0,exact:0,values:0,originalStrong:0}});}
      else if (!same(row.entries[0], value)) {
        counts.wrong++;
        const primary=row.entries[0];
        const differences=Object.fromEntries(['value','base','bonus','percent','seconds']
          .filter(key=>value[key]!==undefined&&value[key]!==primary[key])
          .map(key=>[key,differenceType(value[key],primary[key])]));
        issues.push({id,kind:'wrong',review:row.review,matchingAlternative:row.entries.some(entry=>same(entry,value)),
          differences,matchingOtherReference:expected.some(([otherId,other])=>otherId!==id&&same(primary,other)),
          evidence:result.evidence[id]});
        if (!row.review) counts.wrongAuto++;
        if (row.entries.some(entry => same(entry, value))) counts.alternatives++;
      } else {
        counts.correct++;
        if (row.review) counts.reviewCorrect++;
      }
    }
    const ids = new Set(expected.map(([id]) => id));
    for (const row of result.rows) if (!ids.has(row.id) && row.entries.length) {
      counts.unexpected++;issues.push({id:row.id,kind:'unexpected',review:row.review}); if (!row.review) counts.wrongAuto++;
    }
    console.log(JSON.stringify({engine, language: manifest.language, expected: expected.length,
      mode: videoMode ? 'video' : 'screenshots', screenshots: pictures.length, rejected: result.rejected,
      elapsedMs: result.elapsedMs, video: result.video, metrics: result.metrics, retryError: result.retryError, ...counts}));
    if (issues.length) console.log('OCR_ISSUES '+JSON.stringify(issues));
    assert.equal(counts.wrongAuto, 0, 'Incorrect automatically confirmed readings');
    assert.equal(counts.wrong, 0, 'Incorrect primary OCR readings');
    assert.equal(counts.missing, 0, 'Missing OCR readings');
    if (!videoMode) assert.equal(result.rejected, 0, 'Rejected screenshot');
    if (videoMode) assert(!result.retryError, 'Video reserve read failed');
    if (manifest.complete || videoMode) assert.equal(counts.unexpected, 0);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
