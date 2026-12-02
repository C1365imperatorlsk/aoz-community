'use strict';
const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// Supply OCR engine output so these cases exercise the browser scan and reconciliation deterministically.
function scanner(images, preferred = 'en', {failNewWorker = false, bundled = true, failInitialization = false, instrumentLineRecovery = false} = {}) {
  const document = {
    currentScript: {src: 'https://example.test/data/city-import-ocr.js', hasAttribute: () => bundled},
    head: {append: tag => tag.onload()},
    createElement(tag) {
      if (tag === 'script') return {};
      const canvas = {};
      canvas.getContext = () => ({
        fillRect() {},
        drawImage(source, ...args) {
          canvas.image = source.image;
          canvas.contrast = source.contrast;
          canvas.numbersOnly = source.width > canvas.width;
          canvas.zoomed = args.length === 8 && canvas.width > source.width;
          canvas.yOffset = args.length === 8 ? args[1] - args[5] : 0;
          if (args.length === 8 && source.width === 100 && args[2] === 100) {
            (canvas.bands ||= []).push({top: args[1] * 1.23 + 18, count: args[7], dest: args[5]});
          }
        },
        getImageData(x,y,w,h) {
          if(x===0&&y===0&&w===canvas.width&&h===canvas.height){
            const data=new Uint8Array(w*h*4);
            for(let i=0;i<data.length;i+=4){const v=(i/4)%w%5===0?240:130;data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;}
            return {data};
          }
          return {data: new Uint8Array(123 * 123 * 4)};
        },
        putImageData(_pixels,x,y) { canvas.contrast = true;if(x===0&&y===0)canvas.labelOnly=true; }
      });
      return canvas;
    }
  };
  let lineRecoveryCalls = 0;
  let workers = 0;
  const terminated = [];
  const window = {Tesseract: {async createWorker(models, _oem, options) {
    assert(Array.isArray(models) && models.every(code => typeof code === 'string'));
    if (failInitialization) { options.errorHandler('fixture initialization failed'); return new Promise(() => {}); }
    if (++workers > 1 && failNewWorker) throw new Error('evidence-worker-unavailable');
    const workerId=workers;
    return {async setParameters() {}, async terminate() { terminated.push(workerId); }, async recognize(canvas) {
      const fixture = images[canvas.image];
      if (workerId > 1 && fixture.secondaryFailure) throw new Error('fixture secondary recognition failed');
      if (fixture.invalid || (fixture.requiredModel && models[0] !== fixture.requiredModel)) {
        return {data: {blocks: []}};
      }
      if (fixture.splitLabels) {
        const word=(text,x0,x1)=>({text,confidence:95,bbox:{x0,x1}});
        const row=(y0,words)=>({words,confidence:95,bbox:{y0,y1:y0+10}});
        const labels=['سرعة المسير','سرعة التجنيد','بحث التكنولوجيا'];
        const header=row(22,[word(fixture.titleOnlyContrast&&!canvas.contrast||fixture.titleOnlyContrast&&canvas.labelOnly?'?':fixture.title||'التفاصيل',80,139)]);
        const values=fixture.values||['%24.5+','%8.125+','%9.4+'];
        const lines=canvas.labelOnly?[header,...labels.map((label,i)=>row(80+i*40,[word(label,91,139)]))]
          : canvas.numbersOnly&&models[0]==='eng'?values.flatMap((v,i)=>v?[row(80+i*40,[word(v,26,43)])]:[])
          : fixture.keepOriginal?[header,row(80,[word(labels[0],91,139),word('+12.5%',26,43)])]:[header];
        if(canvas.labelOnly&&fixture.overlap)lines.push(row(85,[word('سرعة التجنيد',91,139)]));
        if(canvas.numbersOnly&&fixture.duplicateNumber)lines.push(row(81,[word('+30%',26,43)]));
        return {data:{blocks:[{paragraphs:[{lines}]}]}};
      }
      if (fixture.mirrored) {
        const word = (text, x0, x1) => ({text, confidence: 95, bbox: {x0, x1}});
        const row = (y0, words) => ({words, confidence: 95, bbox: {y0, y1: y0 + 10}});
        const labels = ['سرعة المسير', 'سرعة التجنيد', 'بحث التكنولوجيا'];
        const lines = canvas.numbersOnly && models[0] === 'eng'
          ? fixture.values.flatMap((value, index) => value ? [row(52 + 27 * index, [word(value, 26, 43)])] : [])
          : [row(22, [word(fixture.title || 'التفاصيل', 110, 144)]),
            ...labels.map((label, index) => row(51 + 27 * index,
              [word(label, 99, 149), word(fixture.initial[index], 26, 43)]))];
        return {data: {blocks: [{paragraphs: [{lines}]}]}};
      }
      if (fixture.bottom) {
        const word = (text, x0) => ({text, confidence: 95, bbox: {x0}});
        const line = (y0, words) => ({words, bbox: {y0}, confidence: 95});
        const lines = canvas.zoomed ? [
          line(36, [word('Recruitment', 40), word('speed', 95), word('+99%', 177)]),
          line(54, [word('Healing', 40), word('speed', 95), word('+382.9%', 177)])
        ] : [
          line(22, [word('Details', 23)]),
          line(62, [word('March', 23), word('speed', 43), word('+24.5%', 104)]),
          line(127, [word('Recruitment', 23), word('speed', 61), word('+17.6%', 104)])
        ];
        return {data: {blocks: [{paragraphs: [{lines}]}]}};
      }
      const {normal, enhanced, confidence = 95} = images[canvas.image];
      const value = canvas.contrast ? enhanced : normal;
      const quality = canvas.contrast ? 95 : confidence;
      const word = (text, x0) => ({text, confidence: quality, bbox: {x0}});
      const lines = [
        {words: [word('Details', 23)], bbox: {y0: 22}, confidence: 95},
        {words: [word('March', 23), word('speed', 43), word(value, 104)],
          bbox: {y0: 62 - canvas.yOffset}, confidence: quality}
      ];
      if (fixture.scattered) {
        const row = (label, y, value) => ({words: [...label.split(' ').map((text,i)=>word(text,23+i*24)),word(value,104)],bbox:{y0:y},confidence:quality});
        lines[1] = row('March speed',45,canvas.contrast?'+24.5%':'+24.?%');
        lines.push(row('Recruitment speed',117,canvas.contrast?'+17.6%':'+17.?%'));
        lines.push(row('Technology research',80,'+12.5%'));
      }
      if (images[canvas.image].extra) lines.push({
        words: [word('Recruitment', 23), word('speed', 61), word('+17.6%', 104)],
        bbox: {y0: 92 - canvas.yOffset}, confidence: 95
      });
      const mapped = canvas.bands ? lines.flatMap(line => {
        const top = fixture.scattered ? line.bbox.y0 : line.bbox.y0 + canvas.yOffset;
        const band = canvas.bands.find(b=>top>=b.top && top+5<=b.top+b.count);
        return band ? [{...line,bbox:{y0:top-band.top+band.dest,y1:top-band.top+band.dest+5}}] : [];
      }) : lines;
      return {data: {blocks: [{paragraphs: [{lines:mapped}]}]}};
    }};
  }}};
  const context = vm.createContext({document, window, URL, Blob, DOMException, setTimeout, clearTimeout, crypto: webcrypto,
    createImageBitmap: async blob => {const image=new Uint8Array(await blob.arrayBuffer())[41];return {width:100,height:images[image]?.splitLabels?220:100,image};}});
  for (const file of ['city-import-details.js', 'city-import-core.js', 'city-import-ocr.js']) {
    let source=fs.readFileSync(path.join(__dirname, '..', 'data', file), 'utf8');
    if(instrumentLineRecovery&&file==='city-import-ocr.js'){
      source=source.replace('async function recoverMirroredVideoLines() {','async function recoverMirroredVideoLines() { recordLineRecovery(); return;');
      context.recordLineRecovery=()=>{lineRecoveryCalls++;};
    }
    vm.runInContext(source, context);
  }
  const run = (indices, options = {}) => {
    const makeFile = index => {
      const header = Buffer.alloc(42);
      Buffer.from('89504e470d0a1a0a0000000d494844520000006400000064', 'hex').copy(header);
      header.write('IDAT', 37);
      header[41] = index;
      return new Blob([header]);
    };
    return vm.runInContext('CityImportOCR.scan', context)(indices.map(makeFile), {
      preferred, signal: options.signal || new AbortController().signal,
      parallelWorkers: options.parallelWorkers,
      experimentalLineRecovery: options.experimentalLineRecovery,
      ...(options.nextVideoFrames ? {nextVideoFrames: state => options.nextVideoFrames(state, makeFile)} : {})
    });
  };
  run.geometry = vm.runInContext('CityImportOCR', context);
  run.terminated = terminated;
  run.lineRecoveryCalls=()=>lineRecoveryCalls;
  return run;
}

test('re-reads overlapping conflicts in both upload orders and retains the disagreeing reading', async () => {
  const scan = scanner([{normal: '+31.7%', enhanced: '+37.5%'}, {normal: '+37.5%', enhanced: '+37.5%'}]);
  for (const order of [[0, 1], [1, 0]]) {
    const {rows: [row]} = await scan(order);
    assert.equal(row.conflict, true);
    assert.equal(row.review, true);
    assert.deepEqual(Array.from(row.readings, reading => reading.entry.value), ['37.5', '31.7']);
    assert.equal(row.readings[0].images.size, 2);
  }
});

test('retries Arabic value boxes separately from their right-to-left labels', async () => {
  const scan = scanner([{mirrored: true, initial: ['7+', '8+', '+2'],
    values: ['−٢٤٫٥٪', '+ 08.125%', '۹٫۴٪']}], 'ar');
  const result = await scan([0]);
  assert.deepEqual(Array.from(result.rows, row => [row.stat.id, row.readings[0].entry?.value, row.review]),
    [['march.speed', '-24.5', true], ['training.speed', '8.125', true], ['research.speed', '9.4', true]]);
});

test('a separate numeric pass cannot replace an already readable mirrored value', async () => {
  const scan = scanner([{mirrored: true, initial: ['+24.5%', 'broken', '8+'],
    values: ['+57.5%', '+8.125%', null]}], 'ar');
  const result = await scan([0]);
  assert.equal(result.rows.find(row => row.stat.id === 'march.speed').readings[0].entry.value, '24.5');
  assert.equal(result.rows.find(row => row.stat.id === 'training.speed').readings[0].entry.value, '8.125');
  assert.equal(result.rows.find(row => row.stat.id === 'research.speed').readings[0].entry, null);
});

test('an unavailable numeric model leaves the original mirrored readings usable', async () => {
  const scan = scanner([{mirrored: true, initial: ['+24.5%', 'broken', '8+'],
    values: ['+57.5%', '+8.125%', null]}], 'ar', {failNewWorker: true});
  const result = await scan([0]);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.rows.find(row => row.stat.id === 'march.speed').readings[0].entry.value, '24.5');
});

test('keeps verified Arabic labels available for manual entry if every value is unreadable', async () => {
  for (const failNewWorker of [false, true]) {
    const scan = scanner([{mirrored: true, initial: ['broken', 'broken', 'broken'],
      values: [null, null, null]}], 'ar', {failNewWorker});
    const result = await scan([0]);
    assert.equal(result.rejected.length, 0);
    assert.deepEqual(Array.from(result.rows, row => [row.stat.id, row.readings[0].entry, row.review]),
      [['march.speed', null, true], ['training.speed', null, true], ['research.speed', null, true]]);
    assert.equal(result.observations[0].unmatched, 3);
  }
});

test('numbers beside Arabic text need sufficient evidence of a Details screen', async () => {
  const scan = scanner([{mirrored: true, title: 'ملف شخصي', initial: ['7+', '8+', '+2'],
    values: ['+24.5%', '+8.125%', '+9.4%']}], 'ar');
  const result = await scan([0]);
  assert.equal(result.rows.length, 0);
  assert.equal(result.rejected[0].reason, 'screen');
});

test('corroborates a low-confidence reading while leaving an inferred sign for review', async () => {
  const scan = scanner([{normal: '+24.5%', enhanced: '+24.5%', confidence: 30}, {normal: '19.25%', enhanced: '19.25%'}]);
  const {rows: [corroborated]} = await scan([0]);
  assert.equal(corroborated.review, false);
  assert.equal(corroborated.readings[0].entry.value, '24.5');
  const {rows: [inferred]} = await scan([1]);
  assert.equal(inferred.review, true);
});

test('reports an unreadable row only while no screenshot has a reliable reading for it', async () => {
  const scan = scanner([{normal: '+24.?%', enhanced: '+24.?%', extra: true}, {normal: '+24.5%', enhanced: '+24.5%'}]);
  const unreadable = await scan([0]);
  assert.equal(unreadable.observations[0].unmatched, 1);
  const recovered = await scan([0, 1]);
  assert.equal(recovered.rows.find(row => row.stat.id === 'march.speed').readings[0].entry.value, '24.5');
  assert.equal(recovered.observations[0].unmatched, 0);
});

test('keeps recovered contrast-only values marked for review', async () => {
  const scan = scanner([{normal: '+24.?%', enhanced: '+24.5%', extra: true}]);
  const result = await scan([0]);
  const row = result.rows.find(row => row.stat.id === 'march.speed');
  assert.equal(row.readings[0].entry.value, '24.5');
  assert.equal(row.review, true);
});

test('retains a reliable contradictory recheck even for a single screenshot', async () => {
  const scan = scanner([{normal: '+24.5%', enhanced: '+24.8%', confidence: 30}]);
  const {rows: [row]} = await scan([0]);
  assert.equal(row.conflict, true);
  assert.equal(row.review, true);
  assert.deepEqual(Array.from(row.readings, reading => reading.entry.value).sort(), ['24.5', '24.8']);
});

test('byte-identical screenshots do not add independent votes', async () => {
  const scan = scanner([{normal: '+31.7%', enhanced: '+31.7%'}, {normal: '+37.5%', enhanced: '+37.5%'}]);
  const {rows: [row]} = await scan([0, 0, 1]);
  assert.equal(row.conflict, true);
  assert.equal(row.images.size, 3);
  assert.equal(row.readings.find(reading => reading.entry.value === '31.7').images.size, 1);
});


test('recovers a missing bottom row for manual review without replacing already readable values', async () => {
  const result = await scanner([{bottom: true}])([0]);
  const values = Object.fromEntries(Array.from(result.rows, row => [row.stat.id, row]));
  assert.equal(values['training.speed'].readings[0].entry.value, '17.6');
  assert.equal(values['training.speed'].conflict, false);
  assert.equal(values['hospital.healingSpeed'].readings[0].entry.value, '382.9');
  assert.equal(values['hospital.healingSpeed'].review, true);
});


test('CDN initialization uses language names instead of binary model objects', async () => {
  const result = await scanner([{normal: '+24.5%', enhanced: '+24.5%'}], 'en', {bundled: false})([0]);
  assert.equal(result.rows[0].readings[0].entry.value, '24.5');
});

test('an OCR initialization error rejects instead of waiting for the timeout', async () => {
  const scan = scanner([{normal: '+24.5%', enhanced: '+24.5%'}], 'ru', {bundled: false, failInitialization: true});
  await assert.rejects(scan([0]), /ocr-worker/);
});

test('adaptive video reads reserve frames without another worker and retains conflicts', async () => {
  const scan=scanner([{normal:'+31.7%',enhanced:'+31.7%'},{normal:'+37.5%',enhanced:'+37.5%',extra:true}], 'en', {failNewWorker:true});
  let calls=0;
  const r=await scan([0],{nextVideoFrames:(state,makeFile)=>++calls===1?[makeFile(1)]:[]});
  assert.equal(calls,2);
  assert.equal(r.observations.length,2);
  const march=r.rows.find(row=>row.stat.id==='march.speed');
  assert.equal(march.conflict,true);assert.equal(march.review,true);
  assert.equal(march.readings.length,2);
  assert(r.rows.some(row=>row.stat.id==='training.speed'));
  assert.equal(r.observations[0].sourceIndex,r.observations[1].sourceIndex);
});
test('video accepts nine primary frames, screenshot mode still rejects nine',async()=>{
  const scan=scanner([{normal:'+31.7%',enhanced:'+31.7%'}]);
  await assert.rejects(scan(Array(9).fill(0)),/ocr-batch/);
  const r=await scan(Array(9).fill(0),{nextVideoFrames:()=>[]});
  assert.equal(r.observations.length,9);assert.equal(r.rows[0].readings[0].images.size,1);
});
test('failed optional video retry preserves initial rows',async()=>{
  const r=await scanner([{normal:'+31.7%',enhanced:'+31.7%'}])([0],{
    nextVideoFrames:()=>{throw Error('decode failure');}
  });
  assert.equal(r.retryError,true);assert.equal(r.rows[0].readings[0].entry.value,'31.7');
});

test('video ignores menus around a verified screen without switching models',async()=>{
  const scan=scanner([{invalid:true},{normal:'+24.5%',enhanced:'+24.5%'},{invalid:true}], 'en', {failNewWorker:true});
  const result=await scan([0,1,2],{nextVideoFrames:()=>[]});
  assert.equal(result.rows[0].readings[0].entry.value,'24.5');
  assert.equal(result.rejected.length,2);
  assert.equal(result.metrics.workerStarts,1);
  assert.equal(result.metrics.discoveryPasses,0);
  assert.equal(result.metrics.fingerprints,3);
  assert.equal(result.metrics.recognitionPasses,5);
});
test('video retries language discovery once when initial model finds no screen',async()=>{
  const scan=scanner([{normal:'+24.5%',enhanced:'+24.5%',requiredModel:'rus'}]);
  const result=await scan([0],{nextVideoFrames:()=>[]});
  assert.equal(result.rows[0].readings[0].entry.value,'24.5');
  assert.equal(result.observations.length,1);
  assert.equal(result.rejected.length,0);
  assert.equal(result.metrics.discoveryPasses,1);
  assert.equal(result.metrics.workerStarts,2);
});
test('video with no valid screen ends after one discovery replay',async()=>{
  const result=await scanner([{invalid:true}])([0],{nextVideoFrames:()=>[]});
  assert.equal(result.rows.length,0);
  assert.equal(result.rejected.length,1);
  assert.equal(result.metrics.discoveryPasses,1);
  assert.equal(result.metrics.workerStarts,5);
});
test('screenshot mode still performs language discovery on each unrecognized frame',async()=>{
  const r=await scanner([{normal:'+24.5%',enhanced:'+24.5%',requiredModel:'rus'}])([0]);
  assert.equal(r.rows[0].readings[0].entry.value,'24.5');
  assert.equal(r.metrics,undefined);
});

test('sparse row strips are sorted, merged and bounded',()=>{
  const {focusBands,mapBandLine}=scanner([]).geometry;
  const atlas=focusBands([.82,.22,.24,.22],1600,18);
  assert.equal(atlas.bands.length,2);
  assert(atlas.atlasHeight<800);
  const frame={...atlas,pad:18};
  for(const band of atlas.bands){
    const y=band.dest+8;
    assert.equal(mapBandLine({bbox:{y0:y,y1:y+6}},frame),band.top+26);
  }
  assert.equal(mapBandLine({bbox:{y0:atlas.bands[0].dest-1,y1:atlas.bands[0].dest+5}},frame),null);
  assert.equal(focusBands([-.1],1600),null);
  assert.equal(focusBands(Array.from({length:20},(_,i)=>i/20),1600),null);
});
test('video sparse recheck reads separated rows without losing their coordinates',async()=>{
  const r=await scanner([{scattered:true,normal:'+24.?%',enhanced:'+24.5%'}])([0],{nextVideoFrames:()=>[]});
  assert.equal(r.rows.find(row=>row.stat.id==='march.speed').readings[0].entry.value,'24.5');
  assert.equal(r.rows.find(row=>row.stat.id==='training.speed').readings[0].entry.value,'17.6');
  assert(r.metrics.focusedPasses>0);
  assert(r.metrics.focusPixels<r.metrics.fullEquivalentPixels*.70);
  assert.equal(r.rows.find(row=>row.stat.id==='march.speed').review,true);
  assert.equal(r.rows.find(row=>row.stat.id==='training.speed').review,true);
});

test('a single exact video frame remains a review candidate',async()=>{
  const r=await scanner([{normal:'+24.5%',enhanced:'+24.5%'}])([0],{nextVideoFrames:()=>[]});
  assert.equal(r.rows[0].review,true);
  assert.equal(r.rows[0].corroboratedFrames,1);
});
test('two distinct matching video frames corroborate, identical bytes do not',async()=>{
  const scan=scanner([{normal:'+24.5%',enhanced:'+24.5%'},{normal:'+24.5%',enhanced:'+24.5%'}]);
  const identical=await scan([0,0],{nextVideoFrames:()=>[]});
  assert.equal(identical.rows[0].review,true);
  assert.equal(identical.rows[0].corroboratedFrames,1);
  const distinct=await scan([0,1],{nextVideoFrames:()=>[]});
  assert.equal(distinct.rows[0].review,false);
  assert.equal(distinct.rows[0].corroboratedFrames,2);
});
test('contrast recovery does not manufacture a second strong video observation',async()=>{
  const r=await scanner([{normal:'+24.5%',enhanced:'+24.5%'},{normal:'+24.5%',enhanced:'+24.5%',confidence:30}])([0,1],{nextVideoFrames:()=>[]});
  assert.equal(r.rows[0].corroboratedFrames,1);
  assert.equal(r.rows[0].review,true);
});

test('video skips corroborated leading rechecks but retains conflicting alternative',async()=>{
  const scan=scanner([{normal:'+24.5%',enhanced:'+24.5%'},{normal:'+24.5%',enhanced:'+24.5%'},{normal:'+24.8%',enhanced:'+24.8%',confidence:30}]);
  const result=await scan([0,1,2],{nextVideoFrames:()=>[]});
  const row=result.rows.find(r=>r.stat.id==='march.speed');
  assert.equal(row.readings[0].entry.value,'24.5');
  assert(row.readings.some(r=>r.entry?.value==='24.8'));
  assert.equal(row.conflict,true);assert.equal(row.review,true);
  assert.equal(row.corroboratedFrames,2);
  assert.equal(result.metrics.recognitionPasses,4);
});

test('opt-in second video worker preserves readings, conflicts and frame ordering',async()=>{
  const fixtures=[{normal:'+24.5%',enhanced:'+24.5%'},{normal:'+24.5%',enhanced:'+24.5%'},{normal:'+24.8%',enhanced:'+24.8%'},{normal:'+24.5%',enhanced:'+24.5%'}];
  const options={nextVideoFrames:()=>[]};
  const serial=await scanner(fixtures)([0,1,2,3],options);
  const parallel=await scanner(fixtures)([0,1,2,3],{...options,parallelWorkers:2});
  const summary=r=>JSON.stringify(r.rows.map(row=>({id:row.stat.id,review:row.review,conflict:row.conflict,corroboratedFrames:row.corroboratedFrames,entries:row.readings.map(reading=>reading.entry)})));
  assert.equal(summary(parallel),summary(serial));
  assert.equal(serial.metrics.workerStarts,1);
  assert.equal(parallel.metrics.workerStarts,2);
  assert(parallel.metrics.prefetchedFrames>0);
  assert.equal(parallel.metrics.parallelFallbacks,0);
  assert.equal(JSON.stringify(parallel.observations.map(o=>o?.frameFingerprint)),JSON.stringify(serial.observations.map(o=>o?.frameFingerprint)));
});
test('failed secondary initialization falls back to one worker without losing frames',async()=>{
  const fixtures=Array.from({length:4},()=>({normal:'+24.5%',enhanced:'+24.5%'}));
  const result=await scanner(fixtures,'en',{failNewWorker:true})([0,1,2,3],{parallelWorkers:2,nextVideoFrames:()=>[]});
  assert.equal(result.metrics.workerStarts,2);
  assert.equal(result.metrics.parallelFallbacks,1);
  assert.equal(result.metrics.prefetchedFrames,0);
  assert.equal(result.observations.length,4);
  assert.equal(result.rows[0].readings[0].entry.value,'24.5');
  assert.equal(result.rows[0].corroboratedFrames,4);
  assert.equal(result.rows[0].review,false);
});
test('failed secondary recognition falls back to original read',async()=>{
  const fixtures=Array.from({length:4},(_,i)=>({normal:'+24.5%',enhanced:'+24.5%',secondaryFailure:i===2}));
  const result=await scanner(fixtures)([0,1,2,3],{parallelWorkers:2,nextVideoFrames:()=>[]});
  assert.equal(result.metrics.parallelFallbacks,1);
  assert.equal(result.observations.length,4);
  assert.equal(result.rejected.length,0);
  assert.equal(result.rows[0].corroboratedFrames,4);
  assert.equal(result.rows[0].review,false);
});
test('parallel option does not change screenshot mode or the Arabic numeric-worker bound',async()=>{
  const screenshot=await scanner([{normal:'+24.5%',enhanced:'+24.5%'}])([0],{parallelWorkers:2});
  assert.equal(screenshot.metrics,undefined);
  const ar=await scanner([{mirrored:true,initial:['+24.5%','+8.125%','+9.4%'],values:['+24.5%','+8.125%','+9.4%']}],'ar')([0,0,0],{parallelWorkers:2,nextVideoFrames:()=>[]});
  assert.equal(ar.metrics.prefetchedFrames,0);
});

test('separate signed percent recovery is conservative and always unchecked',()=>{
  const recover=scanner([]).geometry.signedPercentRecovery;
  const row={stat:{unit:'percent'},score:1,uncertain:true,raw:'123.4%',entry:{unit:'percent',value:'123.4'}};
  const fixed=recover(row,'-123.4%',88,'ru');
  assert.equal(fixed.entry.value,'-123.4');
  assert.equal(fixed.uncertain,true);
  assert.equal(fixed.numericRetry,true);
  assert.equal(fixed.originalRaw,row.raw);
  for(const [input,value,confidence] of [[row,'-123.5%',88],[row,'123.4%',88],[row,'-123.4%',19],[{...row,score:.95},'-123.4%',88],[{...row,uncertain:false},'-123.4%',88],[{...row,raw:'+123.4%'},'-123.4%',88]])
    assert.equal(recover(input,value,confidence,'ru'),null);
  const unreadable={...row,entry:null,raw:'-12 3%'};
  const recovered=recover(unreadable,'-12.3%',29,'ru');
  assert.equal(recovered.entry.value,'-12.3');
  assert.equal(recovered.uncertain,true);
});

test('Arabic video reuses one numeric worker across frames and terminates both workers', async () => {
  const fixtures = Array.from({length:3}, () => ({mirrored:true,
    initial:['+24.5%','broken','8+'], values:['+24.5%','+8.125%','+9.4%']}));
  const scan = scanner(fixtures,'ar');
  const result = await scan([0,1,2],{nextVideoFrames:()=>[]});
  assert.equal(result.metrics.workerStarts,2);
  assert.equal(result.observations.length,3);
  assert.equal(result.rejected.length,0);
  assert.equal(result.rows.find(row=>row.stat.id==='training.speed').readings[0].entry.value,'8.125');
  assert.equal(result.rows.find(row=>row.stat.id==='training.speed').review,true);
  assert.deepEqual(scan.terminated.slice().sort((a,b)=>a-b),[1,2]);
});
test('failed Arabic video numeric pass retains prior readings and recreates the worker', async () => {
  const fixture = {mirrored:true,initial:['+24.5%','broken','8+'],values:['+24.5%','+8.125%','+9.4%']};
  const scan = scanner([fixture,{...fixture,secondaryFailure:true},fixture],'ar');
  const result = await scan([0,1,2],{nextVideoFrames:()=>[]});
  assert.equal(result.metrics.workerStarts,3);
  assert.equal(result.rejected.length,0);
  assert.equal(result.observations[1].found.find(row=>row.stat.id==='march.speed').entry.value,'24.5');
  assert.equal(result.observations[2].found.find(row=>row.stat.id==='training.speed').entry.value,'8.125');
  assert.deepEqual(scan.terminated.slice().sort((a,b)=>a-b),[1,2,3]);
});
test('Arabic screenshot numeric retries retain their separate worker lifecycle',async()=>{
  const fixture={mirrored:true,initial:['+24.5%','broken','8+'],values:['+24.5%','+8.125%','+9.4%']};
  const scan=scanner([fixture,fixture],'ar');
  const result=await scan([0,1]);
  assert.equal(result.rejected.length,0);
  assert.deepEqual(scan.terminated.slice().sort((a,b)=>a-b),[1,2,3]);
});

test('mirrored split pass recovers exact labels and numbers for screenshots and video',async()=>{
  for(const options of [{},{nextVideoFrames:()=>[]}]){
    const result=await scanner([{splitLabels:true}],'ar')([0],options);
    assert.equal(result.rejected.length,0);
    assert.deepEqual(Array.from(result.rows,row=>[row.stat.id,row.readings[0].entry?.value,row.review]),
      [['march.speed','24.5',true],['training.speed','8.125',true],['research.speed','9.4',true]]);
  }
});
test('mirrored split pass preserves readable original and rejects unverified or overlapping rows',async()=>{
  const kept=await scanner([{splitLabels:true,keepOriginal:true}],'ar')([0]);
  assert.equal(kept.rows.find(row=>row.stat.id==='march.speed').readings[0].entry.value,'12.5');
  for(const fixture of [{splitLabels:true,title:'ملف شخصي'},{splitLabels:true,overlap:true}]){
    const result=await scanner([fixture],'ar')([0]);
    assert.equal(result.rows.length,0);
  }
});
test('mirrored split pass retains manual rows when numeric recognition fails',async()=>{
  const result=await scanner([{splitLabels:true,values:[null,null,null]}],'ar')([0]);
  assert.equal(result.rejected.length,0);
  assert.equal(result.rows.length,3);
  assert(result.rows.every(row=>row.review&&row.readings[0].entry===null));
});
test('mirrored split pass refuses ambiguous numeric lines',async()=>{
  const result=await scanner([{splitLabels:true,duplicateNumber:true}],'ar')([0]);
  assert.equal(result.rows.find(row=>row.stat.id==='march.speed').readings[0].entry,null);
  assert.equal(result.rows.find(row=>row.stat.id==='training.speed').readings[0].entry.value,'8.125');
});

test('mirrored numeric agreement is limited to complete matching low-confidence reads',()=>{
  const agree=scanner([]).geometry.mirroredNumericAgreement;
  const line=(text,confidence)=>({confidence,words:[{text,bbox:{x0:10}}]});
  const row={stat:{unit:'percent'},score:1,entry:null};
  for(const [raw,other] of [['%72.5+','+72.5%'],['٪٧٢٫٥−','−۷۲٫۵٪'],['%0+','+0%']]){
    const result=agree(row,line(raw,50),line(other,90));
    assert.ok(result);
    assert.equal(result.uncertain,true);
    assert.equal(result.numericRetry,true);
  }
  assert.equal(agree({...row,stat:{unit:'integer'}},line('230+',40),line('+230',90)).entry.value,'230');
  for(const [r,a,b] of [
    [row,line('%72.5+',50),line('%72.6+',90)],
    [row,line('%72.5+',50),line('%72.5-',90)],
    [row,line('%72.5+',34),line('%72.5+',90)],
    [row,line('%72.5+',65),line('%72.5+',90)],
    [row,line('%72.5+',50),line('%72.5+',64)],
    [row,line('%72.5+',NaN),line('%72.5+',90)],
    [row,line('%72.5+',50),line('%72.5+',NaN)],
    [row,line('?',50),line('%72.5+',90)],
    [row,null,line('%72.5+',90)],
    [{...row,score:.95},line('%72.5+',50),line('%72.5+',90)],
    [{...row,entry:{unit:'percent',value:'19'}},line('%72.5+',50),line('%72.5+',90)],
    [{...row,stat:{unit:'ratio'}},line('+2 (3%)',50),line('+2 (3%)',90)],
    [{...row,stat:{unit:'split'}},line('2+',50),line('2+',90)]
  ])assert.equal(agree(r,a,b),null);
});

test('mirrored split recovery combines contrast-only title with exact original labels',async()=>{
  for(const options of [{},{nextVideoFrames:()=>[]}]){
    const result=await scanner([{splitLabels:true,titleOnlyContrast:true}],'ar')([0],options);
    assert.equal(result.rejected.length,0);
    assert.deepEqual(Array.from(result.rows,row=>[row.stat.id,row.readings[0].entry?.value,row.review]),
      [['march.speed','24.5',true],['training.speed','8.125',true],['research.speed','9.4',true]]);
  }
});
test('contrast-only title recovery still rejects another screen and ambiguous labels',async()=>{
  for(const fixture of [{splitLabels:true,titleOnlyContrast:true,title:'ملف شخصي'},
    {splitLabels:true,titleOnlyContrast:true,overlap:true}]){
    const result=await scanner([fixture],'ar')([0]);
    assert.equal(result.rows.length,0);
  }
});

test('masked ratios require a complete explicitly signed read',()=>{
  const api=scanner([]).geometry;
  const row={stat:{id:'troop.block',unit:'ratio'},score:1,entry:null,y:.4};
  const line=(text,confidence)=>({confidence,words:[{text,bbox:{x0:10}}]});
  const candidate=(text,confidence=90)=>api.mirroredRatioCandidate(row,line(text,confidence));
  for(const raw of ['34.5 (%12.6) +','+34.5 (12.6%)','٣٤٫٥ (٪١٢٫٦) +','۳۴٫۵ (٪۱۲٫۶) +']){
    const r=candidate(raw);assert(r);assert.equal(r.entry.value,'34.5');assert.equal(r.entry.percent,'12.6');
    assert.equal(r.videoEvidence,false);assert.equal(r.uncertain,true);
  }
  for(const raw of ['34.5 (12.6%)','34.5 +','?','+34.5 (?%)'])assert.equal(candidate(raw),null);
  assert.equal(candidate('+34.5 (12.6%)',34),null);
  assert.equal(candidate('+34.5 (12.6%)',NaN),null);
  assert.equal(api.mirroredRatioCandidate({...row,score:.99},line('+34.5 (12.6%)',90)),null);
  assert.equal(api.mirroredRatioCandidate({...row,entry:{unit:'ratio',value:'1',percent:'2'}},line('+34.5 (12.6%)',90)),null);
});
test('masked ratio consensus requires two distinct frames and no conflicting complete readings',()=>{
  const api=scanner([]).geometry;
  const row={stat:{id:'troop.block',unit:'ratio'},score:1,entry:null,y:.4};
  const candidate=(text,confidence=90)=>api.mirroredRatioCandidate(row,{confidence,words:[{text,bbox:{x0:10}}]});
  const a=candidate('+34.5 (12.6%)'),b=candidate('34.5 (%12.6) +',65),bad=candidate('+34.6 (12.6%)',40);
  const obs=(frameFingerprint,c,found=[{...row}],lang='ar')=>({lang,frameFingerprint,mirroredRatioCandidates:c,found});
  function check(items,expected){
    api.recoverMirroredRatioConsensus(items);
    const rows=items.flatMap(o=>o.found).filter(r=>r.entry);
    assert.equal(rows.length,expected);return rows;
  }
  const [chosen]=check([obs('a',[a]),obs('b',[b])],1);
  assert.equal(chosen.uncertain,true);assert.equal(chosen.videoEvidence,false);
  check([obs('a',[a]),obs('a',[b])],0);
  check([obs('a',[a]),obs(undefined,[b])],0);
  check([obs('a',[a]),obs('b',[{...b,confidence:64}])],0);
  check([obs('a',[a]),obs('b',[b]),obs('c',[bad])],0);
  const [kept]=check([obs('a',[a]),obs('b',[b]),obs('c',[],[{...row,entry:bad.entry}])],1);
  assert.equal(kept.entry.value,'34.6');
  check([obs('a',[a]),obs('b',[b],[],'en')],0);
  check([obs('a',[a,b])],0);
});

test('individual mirrored line recovery rejects overlap, clipped and mismapped rows',()=>{
  const {mirroredLineBounds:bounds}=scanner([]).geometry;
  const frame={pad:18,width:850,height:1889,yOffset:0};
  const row={score:1,entry:null,y:(420-18)/1889,valueBox:{x1:340,labelStart:560,y0:420,y1:444}};
  assert.deepEqual({...bounds(frame,row,[row])},{left:39,top:414,right:383,bottom:450});
  for(const r of [{...row,bottomRetry:true},{...row,y:.7},{...row,entry:{}},{...row,score:.99},
    {...row,valueBox:{...row.valueBox,y1:5000}},{...row,valueBox:{...row.valueBox,labelStart:50}}])assert.equal(bounds(frame,r,[r]),null);
  assert.equal(bounds(frame,row,[row,{valueBox:{y0:430,y1:449}}]),null);
  assert.equal(bounds({...frame,yOffset:20},row,[row]),null);
});
test('individual mirrored lines require complete signed values and distinct corroborating frames',()=>{
  const api=scanner([]).geometry;
  const row={stat:{id:'march.capacity',unit:'split'},score:1,entry:null};
  const line=(text,confidence)=>({confidence,words:[{text,bbox:{x0:10}}]});
  const candidate=(raw,conf)=>api.mirroredLineCandidate(row,line(raw,conf));
  const a=candidate('10,000 25,600+',80),b=candidate('10000+25600',70),c=candidate('10000+25600',40);
  assert(a&&b&&c);assert.equal(a.entry.base,'10000');assert.equal(a.entry.bonus,'25600');
  assert.equal(candidate('25600+',90),null);assert.equal(candidate('10000 25600',90),null);
  assert.equal(candidate('10000+25600',34),null);
  const first={frame:'a',readings:[a,b]},other={frame:'b',readings:[c,null]};
  const result=api.mirroredLineConsensus([first,other]);
  assert(result);assert.equal(result.uncertain,true);assert.equal(result.videoEvidence,false);
  for(const samples of [[first],[first,{...other,frame:'a'}],[first,{...other,frame:null}],
    [{...first,readings:[a,null]},other],[first,{...other,readings:[candidate('10000+25601',40),null]}],
    [first,other,{frame:'c',readings:[candidate('10000+25601',40),null]}]])assert.equal(api.mirroredLineConsensus(samples),null);
});

test('experimental line recovery is opt-in, not enabled by ordinary video or screenshots',async()=>{
  // Instrument only the dispatch seam. Recovery itself is covered by geometry
  // and consensus tests; no real images or model initialization are required.
  const source=fs.readFileSync(path.join(__dirname,'../data/city-import-ocr.js'),'utf8');
  const match='async function recoverMirroredVideoLines() {';
  assert.ok(source.includes(match));
  const fixture={mirrored:true,initial:['+24.5%','+8.125%','+9.4%'],values:['+24.5%','+8.125%','+9.4%']};
  for(const [video,option,expected] of [[true,undefined,0],[true,false,0],[true,'true',0],[true,true,1],[false,true,0]]){
    const scan=scanner([fixture],'ar',{instrumentLineRecovery:true});
    const result=await scan([0],{experimentalLineRecovery:option,...(video?{nextVideoFrames:()=>[]}: {})});
    assert.equal(scan.lineRecoveryCalls(),expected);
    assert.equal(result.rows.length,3);
  }
});

test('numeric column tolerates leading OCR whitespace without changing sign or digits',async()=>{
  for(const raw of [' -24.5%','\t+24.5%','\u00a0−24.5%']){
    const expected=raw.includes('+')?'24.5':'-24.5';
    for(const options of [{},{nextVideoFrames:()=>[]}]){
      const result=await scanner([{normal:raw,enhanced:raw}])([0],options);
      assert.equal(result.rejected.length,0);
      assert.equal(result.rows.length,1);
      assert.equal(result.rows[0].stat.id,'march.speed');
      assert.equal(result.rows[0].readings[0].entry.value,expected);
    }
  }
  const invalid=await scanner([{normal:' X24.5%',enhanced:' X24.5%'}])([0]);
  assert.equal(invalid.rows.length,0);
});

test('separated Chinese columns recover only unique aligned complete numbers for review',()=>{
  const api=scanner([]).geometry;
  const frame={width:800,height:1600,pad:18,yOffset:0};
  const word=(text,x0,x1)=>({text,confidence:95,bbox:{x0,x1}});
  const line=(y0,words)=>({words,confidence:95,bbox:{y0,y1:y0+24}});
  const label=line(300,[word('近程防禦',50,180)]);
  const number=line(303,[word('+42.5%',530,650)]);
  const data=lines=>({blocks:[{paragraphs:[{lines}]}]});
  const result={lang:'zh',title:true,found:[
    {stat:{id:'march.speed'},score:1,entry:{unit:'percent',value:'24.5'},y:.16},
    {stat:{id:'training.speed'},score:1,entry:{unit:'percent',value:'17.6'},y:.24}
  ]};
  const recovered=api.recoverSeparatedColumns(data([label,number]),frame,result);
  assert.equal(recovered.found.length,3);
  const row=recovered.found[2];
  assert.equal(row.stat.id,'troop.melee.defense');
  assert.equal(row.entry.value,'42.5');
  assert.equal(row.uncertain,true);
  assert.equal(row.numericRetry,true);
  assert.equal(row.videoEvidence,false);
  assert.equal(result.found.length,2);
  for(const lines of [[label],[label,line(350,number.words)],
    [label,number,line(304,[word('+30%',540,650)])],
    [label,number,line(299,[word('中程攻擊',50,180)])],
    [label,line(303,[word('42.5%',530,650)])],
    [line(300,[word('近程防',50,180)]),number]])
    assert.equal(api.recoverSeparatedColumns(data(lines),frame,result),result);
  for(const base of [{...result,lang:'en'},{...result,title:false},
    {...result,found:result.found.slice(0,1)},
    {...result,found:[...result.found,{stat:{id:'troop.melee.defense'},entry:{unit:'percent',value:'99'},score:1,y:.18}]}])
    assert.equal(api.recoverSeparatedColumns(data([label,number]),frame,base),base);
});

test('exact unreadable video labels become unchecked retry anchors only on a verified screen',()=>{
  const api=scanner([]).geometry;
  const result={lang:'en',title:true,found:[
    {stat:{id:'march.speed'},score:1,entry:{unit:'percent',value:'24.5'},y:.16},
    {stat:{id:'training.speed'},score:1,entry:{unit:'percent',value:'17.6'},y:.24}
  ]};
  // Use the public dictionary label, not an approximate spelling.
  const row={label:'melee defense',value:'',confidence:95,header:false,y:.4};
  const recovered=api.retainUnreadableVideoLabels([row],result);
  assert.equal(recovered.found.length,3);
  assert.equal(recovered.found[2].stat.id,'troop.melee.defense');
  assert.equal(recovered.found[2].entry,null);
  assert.equal(recovered.found[2].uncertain,true);
  assert.equal(recovered.found[2].videoEvidence,false);
  assert.equal(recovered.found[2].labelOnlyRetry,true);
  assert.equal(result.found.length,2);
  for(const rows of [[{...row,label:'melee defens'}],[{...row,confidence:40}],
    [{...row,y:.16}],[{...row,header:true}],[{...row,value:'+12%'}],
    [row,{...row,y:.6}],[row,{...row,label:'mid-range attack',y:.405}]])
    assert.equal(api.retainUnreadableVideoLabels(rows,result),result);
  for(const base of [{...result,title:false},{...result,lang:'ar'},{...result,found:result.found.slice(0,1)}])
    assert.equal(api.retainUnreadableVideoLabels([row],base),base);
});

test('video numeric crop targets exact missing and signless percent rows without weakening evidence',()=>{
  const api=scanner([]).geometry;
  const row=(id,raw,entry,extra={})=>({stat:{id,unit:'percent'},raw,entry,score:1,uncertain:true,y:.4,confidence:90,...extra});
  const value={unit:'percent',value:'42.5'};
  const missing=row('missing','?',null);
  const signless=row('signless','42.5%',value);
  const explicit=row('explicit','+42.5%',value);
  const unsafe=row('fuzzy','42.5%',value,{score:.95});
  const resolved=row('resolved','42.5%',value);
  const strong=row('resolved','+42.5%',value,{videoEvidence:true,uncertain:false});
  const already=row('already','?',null);
  const complete=row('already','+42.5%',value);
  const obs=[{lang:'es',found:[signless,explicit,unsafe,missing,resolved,already]},
    {lang:'es',found:[strong,complete]},{lang:'ar',found:[row('arabic','?',null)]}];
  const targets=api.videoNumericTargets(obs);
  assert.deepEqual(Array.from(targets,item=>item.row.stat.id),['missing','signless']);
  assert.equal(api.signedPercentRecovery(signless,'-42.5%',90,'es').entry.value,'-42.5');
  assert.equal(api.signedPercentRecovery(signless,'-43.5%',90,'es'),null);
});

test('video ratio crop accepts only complete explicitly signed exact ratios for manual review',()=>{
  const api=scanner([]).geometry;
  const row={stat:{id:'steadfastness.increase',unit:'ratio'},raw:'?',entry:null,score:1,
    uncertain:true,y:.4,confidence:90};
  assert.equal(api.videoNumericTargets([{lang:'ru',found:[row]}]).length,1);
  const result=api.videoRatioRecovery(row,'+42 (17.5%)',90,'ru');
  assert.equal(result.entry.value,'42');assert.equal(result.entry.percent,'17.5');
  assert.equal(result.videoEvidence,false);assert.equal(result.uncertain,true);
  assert.equal(result.numericRetry,true);
  for(const raw of ['42 (17.5%)','+42 (17.5%','+42 17.5%','+42','+42 (17.5%) +9'])
    assert.equal(api.videoRatioRecovery(row,raw,90,'ru'),null);
  assert.equal(api.videoRatioRecovery(row,'+42 (17.5%)',64,'ru'),null);
  assert.equal(api.videoRatioRecovery({...row,score:.95},'+42 (17.5%)',90,'ru'),null);
  assert.equal(api.videoRatioRecovery({...row,entry:result.entry},'+43 (17.5%)',90,'ru'),null);
});

// The alternate image preparation must remain video-only and share a bounded budget.
test('video numeric fallback retains strict recovery safeguards',()=>{
  const api=scanner([]).geometry;
  const row={stat:{id:'steadfastness.increase',unit:'ratio'},raw:'?',entry:null,score:1,uncertain:true,y:.4,confidence:90};
  for(const raw of ['42 (17.5%)','+42 (17.5%','+42 17.5%'])assert.equal(api.videoRatioRecovery(row,raw,99,'ru'),null);
  const recovered=api.videoRatioRecovery(row,'-42 (17.5%)',90,'ru');
  assert.equal(recovered.entry.value,'-42');assert.equal(recovered.videoEvidence,false);assert.equal(recovered.uncertain,true);
});

test('full row video recovery checks exact label and explicit signed suffix before review',()=>{
  const api=scanner([]).geometry;
  const row={stat:{id:'steadfastness.increase',unit:'ratio'},raw:'?',entry:null,score:1,uncertain:true,y:.4,confidence:90};
  const label='Непоколебимость: увеличивает урон всех бойцов';
  const valid=api.videoFullRowRecovery(row,label+' +83 (23.5%)',95,'ru');
  assert.equal(valid.entry.value,'83');assert.equal(valid.entry.percent,'23.5');assert.equal(valid.videoEvidence,false);assert.equal(valid.uncertain,true);
  for(const text of [label+' 83 (23.5%)',label+' +83 (23.5%',label+' +83 (23.5%)\n'+label,'Упорство: увеличивает урон всех бойцов +83 (23.5%)'])assert.equal(api.videoFullRowRecovery(row,text,95,'ru'),null);
  assert.equal(api.videoFullRowRecovery(row,label+' +83 (23.5%)',84,'ru'),null);
  const percent={...row,stat:{id:'troop.mid.enemyDefenseReduction',unit:'percent'},raw:'271.7%',entry:{unit:'percent',value:'271.7'}};
  const es='Reducción de defensa enemiga de alcance medio';
  assert.equal(api.videoFullRowRecovery(percent,es+' -271.7%',91,'es').entry.value,'-271.7');
  assert.equal(api.videoFullRowRecovery(percent,es+' -271.8%',91,'es'),null);
  assert.ok(api.videoFullRowBounds(.4,.33,.47));assert.equal(api.videoFullRowBounds(.4,.395,.405),null);
});

test('binary percent consensus requires two explicit matching complete reads and an existing conflict alternative',()=>{
  const api=scanner([]).geometry,stat={id:'test',unit:'percent'};
  const read=(text,confidence=90)=>({text,confidence});
  const good=[read('-42.5%'),read('-42.5%',77)];
  assert.equal(api.binaryPercentConsensus(good,stat,'pt').value,'-42.5');
  assert.equal(api.binaryPercentConsensus(good,stat,'pt',[{unit:'percent',value:'42.5'}]),null);
  assert.equal(api.binaryPercentConsensus(good,stat,'pt',[{unit:'percent',value:'-42.5'}]).value,'-42.5');
  for(const bad of [[read('42.5%'),good[1]],[good[0],read('-42.6%')],[good[0],read('-42.5%',74)],[good[0]]])assert.equal(api.binaryPercentConsensus(bad,stat,'pt'),null);
});
