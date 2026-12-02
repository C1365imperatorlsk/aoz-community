'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
for (const file of ['city-import-details', 'city-import-core', 'city-profile-core', 'city-profile-locales']) {
  vm.runInContext(readFileSync(path.join(__dirname, '../data', file + '.js'), 'utf8'), context);
}
const {ocr, screen, city, locales} = vm.runInContext('({ocr: CitySmartImport, screen: CityImportDetails, city: CityProfile, locales: cityImportWords})', context);
const plain = value => JSON.parse(JSON.stringify(value));
const value = (text, unit, lang = 'en') => plain(ocr.readValue(text, unit, lang)?.entry || null);
assert.deepEqual(value('−٢٤٫٥٪', 'percent', 'ar'), {unit: 'percent', value: '-24.5'});
assert.deepEqual(value('\u061c+١٬٢٣٤٪', 'percent', 'ar'), {unit: 'percent', value: '1234'});
assert.deepEqual(value('−۱٬۲۳۴٫۵٪', 'percent', 'ar'), {unit: 'percent', value: '-1234.5'});
assert.deepEqual(value('١٬٢٣٤+٥٬٦٧٨', 'split', 'ar'), {unit: 'split', base: '1234', bonus: '5678'});
for (const malformed of ['+١٬٢٣٤٬٪', '+٬١٢٣٪', '−٬١٢٣٫٤٪', '+١٬٢٣٪', '+١٬٬٢٣٤٪']) {
  assert.equal(value(malformed, 'percent', 'ar'), null);
  assert.equal(ocr.readValue(malformed, 'percent', 'ar', true), null);
}
assert.equal(value('+١٢٣٬(٤٥٪)', 'ratio', 'ar'), null);
// Visual-order RTL recognition is distinct from manual entry and remains reviewable.
const rtlExamples = [
  [
    "%72.5+",
    "percent",
    {
      "unit": "percent",
      "value": "72.5"
    }
  ],
  [
    "٪٧٢٫٥−",
    "percent",
    {
      "unit": "percent",
      "value": "-72.5"
    }
  ],
  [
    "%۷۲٫۵+",
    "percent",
    {
      "unit": "percent",
      "value": "72.5"
    }
  ],
  [
    "%7٢٫۵-",
    "percent",
    {
      "unit": "percent",
      "value": "-72.5"
    }
  ],
  [
    "%١٬٢٣٤٫٥+",
    "percent",
    {
      "unit": "percent",
      "value": "1234.5"
    }
  ],
  [
    "12,345+",
    "integer",
    {
      "unit": "integer",
      "value": "12345"
    }
  ],
  [
    "٢٣٤−",
    "integer",
    {
      "unit": "integer",
      "value": "-234"
    }
  ],
  [
    "10,000 25,600+",
    "split",
    {
      "unit": "split",
      "base": "10000",
      "bonus": "25600"
    }
  ],
  [
    "١٠ ٢٥٠٠−",
    "split",
    {
      "unit": "split",
      "base": "10",
      "bonus": "-2500"
    }
  ],
  [
    "۲۵۰۰+",
    "split",
    {
      "unit": "split",
      "bonus": "2500"
    }
  ],
  [
    "13.2 (%4.5) -",
    "ratio",
    {
      "unit": "ratio",
      "value": "-13.2",
      "percent": "4.5"
    }
  ],
  [
    "١٣٫٢ (٪٤٫٥) +",
    "ratio",
    {
      "unit": "ratio",
      "value": "13.2",
      "percent": "4.5"
    }
  ],
  [
    "80/h 22.5/h+",
    "hourly",
    {
      "unit": "hourly",
      "base": "80",
      "bonus": "22.5"
    }
  ],
  [
    "۸۰/h ۲۲٫۵/h−",
    "hourly",
    {
      "unit": "hourly",
      "base": "80",
      "bonus": "-22.5"
    }
  ],
  [
    "٢٢٫٥/h+",
    "hourly",
    {
      "unit": "hourly",
      "bonus": "22.5"
    }
  ]
];
for (const [raw, unit, entry] of rtlExamples) {
  const parsed = ocr.readValue(raw, unit, 'ar', true);
  assert.deepEqual(plain(parsed?.entry), entry);
  assert.equal(parsed.correction, true);
  assert.equal(ocr.readValue(raw, unit, 'ar'), null);
  for (const lang of screen.languages.filter(lang => lang !== 'ar')) assert.equal(ocr.readValue(raw, unit, lang, true), null);
}
for (const [raw, unit] of [["%72.5","percent"],["%72.5++","percent"],["%7.2.5+","percent"],["%١٬٢٣+","percent"],["%72.5x+","percent"],["1 234+","split"],["1 234 567+","split"],["13.2 (%4.5 -","ratio"],["80/h 22.5+","hourly"],["12.5+","integer"]]) assert.equal(ocr.readValue(raw, unit, 'ar', true), null);

assert.deepEqual(value('+ 21,75%', 'percent', 'pt'), {unit: 'percent', value: '21.75'});
assert.deepEqual(value('+1.234,75%', 'percent', 'it'), {unit: 'percent', value: '1234.75'});
assert.deepEqual(value('+1,234.75%', 'percent'), {unit: 'percent', value: '1234.75'});
assert.deepEqual(value('2,000+3,975', 'split'), {unit: 'split', base: '2000', bonus: '3975'});
assert.deepEqual(value('10 000 + 123 456', 'split'), {unit: 'split', base: '10000', bonus: '123456'});
assert.deepEqual(value('1350/h-42.555/h', 'hourly'), {unit: 'hourly', base: '1350', bonus: '-42.555'});
assert.deepEqual(value('+2/135сек.', 'interval', 'ru'), {unit: 'interval', value: '2', seconds: '135'});
assert.deepEqual(value('-11.7 (8.125%)', 'ratio'), {unit: 'ratio', value: '-11.7', percent: '8.125'});
assert.deepEqual(value('-0 (0%)', 'ratio'), {unit: 'ratio', value: '-0', percent: '0'});
assert.deepEqual(value('+10', 'split'), {unit: 'split', bonus: '10'});
assert.equal(value('+1/0s', 'interval'), null);
assert.equal(value('12.34', 'integer'), null);
assert.equal(value('+12.3junk%', 'percent'), null);
assert.equal(value('+1 23%', 'percent'), null);
assert.equal(value('1,2,3%', 'percent'), null);
assert.equal(value('<svg/onload=alert(1)>', 'percent'), null);
assert.equal(value('1e9%', 'percent'), null);
assert.equal(value('9999999999999999%', 'percent'), null);

const examples = {split: '9+116', integer: '+235', percent: '-42.75%', ratio: '+43 (9.5%)',
  hourly: '300/h+67.75/h', interval: '+2/90s'};

// RTL seconds and alternate Arabic labels must preserve the common stat identifiers.
for (const raw of ["+ثانية170/1","+ ثانية ١٧٠ / ١","+ث۱۷۰/۱","+ث1٧۰/1"]) {
  const parsed = ocr.readValue(raw, 'interval', 'ar', true);
  assert.deepEqual(plain(parsed?.entry), {unit:'interval',value:'1',seconds:'170'});
  assert.equal(parsed.correction,true);
  assert.equal(ocr.readValue(raw,'interval','ar'),null);
}
for (const raw of ["+ثانية0/1","+ثانية170/","+ثانية170/1/2","+170/1x","+ثانية170/1-","ثانية170/1"]) assert.equal(ocr.readValue(raw,'interval','ar',true),null);
const arabicAliases = Object.entries({"march.capacity":"حد وحدات أسطول القوات","march.crossServerCapacity":"توسيع الجيش في الحرب العابرة للعوالم","march.speed":"سرعة المسيرة","training.speed":"تسريع تجنيد الجنود","biochemical.gatherSpeed":"رفع كفاءة تجميع المواد الحيوية","biochemical.gatherCapacity":"رفع الحد الأقصى لتجميع المواد الحيوية","biochemical.trainingCapacity":"زيادة سعة تجنيد وحدات الزومبي الحيوية","biochemical.marchCapacity":"زيادة سعة حملات وحدات الزومبي الحيوية","production.steel":"إنتاج الحديد","production.food":"إنتاج الغذاء","gathering.food":"زيادة جمع الغذاء","gathering.oil":"زيادة جمع النفط","gathering.steel":"زيادة جمع الحديد","gathering.mineral":"زيادة جمع المعادن","gathering.gold":"زيادة جمع الذهب","construction.speed":"زيادة سرعة البناء","research.speed":"بحث التقنيات","march.load":"الحمولة","march.zombieSpeed":"سرعة مسيرة مهاجمة الوحوش","mobility.recovery":"استعادة قوة التنقل","hospital.capacity":"زيادة الحد الأقصى للوحدات الجرحى","troop.melee.attack":"هجوم المدى القريب","troop.melee.defense":"دفاع المدى القريب","troop.melee.hp":"صحة المدى القريب","damage.melee.increase":"زيادة الضرر ضد قوات المدى القريب","damage.melee.receivedReduction":"تقليل الضرر المتلقى من قوات المدى القريب","troop.mid.attack":"هجوم المدى المتوسط","troop.mid.defense":"دفاع المدى المتوسط","troop.mid.hp":"صحة المدى المتوسط","damage.mid.increase":"زيادة الضرر ضد قوات المدى المتوسط","damage.mid.receivedReduction":"تقليل الضرر المتلقى من قوات المدى المتوسط","troop.long.attack":"هجوم المدى البعيد","troop.long.defense":"دفاع المدى البعيد","troop.long.hp":"صحة المدى البعيد","damage.long.increase":"زيادة الضرر ضد قوات المدى البعيد","damage.long.receivedReduction":"تقليل الضرر المتلقى من قوات المدى البعيد"});
const arabicAliasRows = arabicAliases.map(([id,label]) => ({label,value:examples[screen.stats.find(s=>s.id===id).unit],confidence:95}));
const aliasResult = ocr.observation([{label:screen.title.ar,value:'',header:true,confidence:95},...arabicAliasRows],'ar');
for (const [id] of arabicAliases) assert.ok(aliasResult?.found.some(row=>row.stat.id===id&&row.score===1&&row.entry),id);
const from = (id, text, lang = 'en', confidence = 95) => ({
  label: screen.stats.find(s => s.id === id).labels[lang], value: text, confidence
});
assert.equal(new Set(screen.stats.map(s => s.id)).size, screen.stats.length);
for (const lang of screen.languages) {
  assert.deepEqual(Object.keys(locales[lang]), Object.keys(locales.en));
  const tokens = screen.stats.map(stat => from(stat.id, examples[stat.unit], lang));
  const observed = ocr.observation(tokens, 'en');
  assert.equal(observed?.lang, lang);
  assert.equal(observed?.screen, 'details');
  assert.equal(observed.found.length, screen.stats.length);
  for (const row of observed.found) {
    const formatted = ocr.format(row.entry, lang);
    assert.deepEqual(value(formatted, row.stat.unit, lang), plain(row.entry), lang + ' ' + row.stat.id);
  }
}
const title = {label: screen.title.en, value: '', header: true, confidence: 96};
const speed = from('march.speed', '+41.7%');
const other = from('march.speed', '+37.5%');
const observation = tokens => ocr.observation([title, ...tokens]);
assert.equal(ocr.observation([{label: 'Invoice', value: '93%'}]), null);
assert.equal(ocr.observation([speed]), null);
const pair = ocr.combine([observation([speed]), observation([speed]), observation([other])]);
assert.equal(pair.length, 1);
assert.equal(pair[0].images.size, 3);
assert.equal(pair[0].readings.length, 2);
assert.equal(pair[0].conflict, true);
assert.equal(pair[0].review, true);
assert.equal(pair[0].readings[0].entry.value, '41.7');
// Three equally supported alternatives must keep their order in all six permutations.
const equalEvidence = [observation([speed]), observation([other]), observation([from('march.speed', '+39.2%')])];
for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
  const [row] = ocr.combine(order.map(index => equalEvidence[index]));
  assert.equal(row.conflict, true);
  assert.equal(row.review, true);
  assert.deepEqual(Array.from(row.readings, reading => reading.entry.value), ['37.5', '39.2', '41.7']);
}
const repeated = ocr.combine([observation([other, other, other]), observation([speed]), observation([speed])])[0];
assert.equal(repeated.readings[0].entry.value, '41.7');
assert.equal(repeated.readings[0].images.size, 2);
assert.equal(repeated.conflict, true);
assert.equal(repeated.review, true);

assert.equal(ocr.combine([observation([from('march.speed', '+41.7%', 'en', 30)])])[0].review, true);
assert.equal(ocr.combine([observation([speed]), observation([speed])])[0].review, false);

const meta = {main: {max: 41}, wall: {max: 41}};
const old = city.empty(meta);
old.profiles.global.levels.main = 19;
old.profiles.global.target = 22;
old.profiles.global.stock[0] = '1114';
old.profiles.v3.stock[0] = '256';
old.profiles.global.systems = {aircraft: {schema: 1, level: 17, modules: {engine: 5}}};
const a = '2026-02-11T00:00:00.000Z', b = '2026-02-12T00:00:00.000Z';
const first = city.applyDetails(old, 'global', {
  'march.speed': value('+31.5%', 'percent'), 'production.food': value('50/h+30.25/h', 'hourly')
}, a);
assert.deepEqual(plain(old.profiles.global.systems), {aircraft: {schema: 1, level: 17, modules: {engine: 5}}});
assert.deepEqual(plain(first.profiles.v3), plain(old.profiles.v3));
assert.deepEqual(plain(city.undoDetails(first, 'global')), plain(old));
assert.equal(city.applyDetails(first, 'global', {'march.speed': value('+31.5%', 'percent')}, b), null);
const second = city.applyDetails(first, 'global', {
  'production.food': value('+32.25/h', 'hourly'), 'training.speed': value('+55%', 'percent')
}, b);
assert.equal(second.profiles.global.systems.details.stats['production.food'].base, '50');
assert.equal(second.profiles.global.systems.details.stats['march.speed'].value, '31.5');
assert.equal(second.profiles.global.levels.main, 19);
assert.equal(second.profiles.global.stock[0], '1114');
const third = city.parse(city.serialize(second, meta, 2), meta);
assert.deepEqual(plain(third), plain(second));
const undo = city.undoDetails(third, 'global');
assert.equal(undo.profiles.global.systems.details.updatedAt, a);
assert.deepEqual(plain(undo.profiles.global.systems.details.stats), plain(first.profiles.global.systems.details.stats));
assert.equal(city.undoDetails(undo, 'global'), null);
assert.throws(() => city.applyDetails(first, 'global', {'march.speed': value('+3', 'integer')}, b));
assert.throws(() => city.applyDetails(old, 'global', {'constructor.prototype': {unit: 'percent', value: 27}}, b));
const newer = plain(first);
newer.profiles.global.systems.details = {schema: 2, different: {data: [1, 'text']}};
delete newer.profiles.global.detailsUndo;
assert.deepEqual(plain(city.validate(newer, meta)), newer);
assert.throws(() => city.applyDetails(newer, 'global', {'march.speed': value('+3%', 'percent')}, b));

const oldRaw = city.serialize(old, meta);
const states = new Map([[city.storageKey, oldRaw]]);
const storage = {getItem: k => states.get(k) ?? null, setItem: (k, v) => states.set(k, v)};
assert.equal(city.save(storage, first, meta, {ifCurrent: 'stale', backup: true}), false);
assert.equal(storage.getItem(city.storageKey), oldRaw);
assert.equal(city.save(storage, first, meta, {ifCurrent: oldRaw, backup: true, reason: 'import'}), true);
assert.equal(city.backups(storage)[0].raw, oldRaw);
assert.deepEqual(plain(city.load(storage, meta).data), plain(first));
const previousRaw = storage.getItem(city.storageKey);
const full = {...storage, setItem(k, v) { if (k === city.backupKey) throw new Error('quota'); storage.setItem(k, v); }};
assert.equal(city.save(full, second, meta, {ifCurrent: previousRaw, backup: true}), false);
assert.equal(storage.getItem(city.storageKey), previousRaw);
console.log(screen.stats.length + ' Details attributes; values, conflict handling and profile migration across 9 locales');

const evidence = (id,text,fp,confidence=95) => {
  const image=observation([from(id,text,'en',confidence)]);
  image.sourceIndex=0; image.frameFingerprint=fp;
  for(const row of image.found) row.videoEvidence=!row.uncertain;
  return image;
};
const partial=evidence('hospital.capacity','+434800','p');
const complete=evidence('hospital.capacity','302000+434800','a');
const completeAgain=evidence('hospital.capacity','302000+434800','b');
let videoRow=ocr.combineVideo([partial,complete,completeAgain])[0];
assert.equal(videoRow.readings[0].entry.base,'302000');
assert.equal(videoRow.readings[0].entry.bonus,'434800');
assert.equal(videoRow.conflict,false);
assert.equal(videoRow.review,false);
assert.equal(videoRow.corroboratedFrames,2);
assert.equal(ocr.combineVideo([partial])[0].incomplete,true);
assert.equal(ocr.combineVideo([partial])[0].review,true);
const conflicting=evidence('hospital.capacity','+434801','c');
videoRow=ocr.combineVideo([complete,completeAgain,conflicting])[0];
assert.equal(videoRow.conflict,true);
assert.equal(videoRow.review,true);
assert.equal(videoRow.readings.length,2);
const fragments=ocr.combineVideo([evidence('hospital.capacity','302000','x'),partial])[0];
assert.equal(fragments.incomplete,true);
assert.equal(fragments.review,true);
assert.equal(ocr.completeEntry(fragments.readings[0].entry),false);
const noHash=evidence('march.speed','+41.7%',undefined);
assert.equal(ocr.combineVideo([noHash,noHash])[0].review,true);
console.log('Strict video corroboration and complete-value priority verified');

// Equal-source video alternatives use genuine distinct-frame corroboration, not lexical order.
const choiceA=evidence('march.speed','+11.2%','a',79);
const choiceB=evidence('march.speed','+41.7%','b');
const choiceC=evidence('march.speed','+41.7%','c');
for(const items of [[choiceA,choiceB,choiceC],[choiceC,choiceA,choiceB]]){
  const row=ocr.combineVideo(items)[0];
  assert.equal(row.readings[0].entry.value,'41.7');
  assert.equal(row.corroboratedFrames,2);
  assert.equal(row.conflict,true);
  assert.equal(row.review,true);
  assert.equal(row.readings.length,2);
}
const repeatedWrong=evidence('march.speed','+11.2%','repeat');
const ranked=ocr.combineVideo([repeatedWrong,repeatedWrong,repeatedWrong,choiceB,choiceC])[0];
assert.equal(ranked.readings[0].entry.value,'41.7');
assert.equal(ranked.corroboratedFrames,2);
assert.equal(ranked.review,true);
console.log('Video alternatives ranked by distinct quality evidence without suppressing conflicts');

for(const raw of ['+1/170cek.','+1/170сeк.','+1/170ceк']) {
  const parsed=ocr.readValue(raw,'interval','ru',true);
  assert.deepEqual(plain(parsed.entry),{unit:'interval',value:'1',seconds:'170'});
  assert.equal(parsed.correction,true);
  assert.equal(ocr.readValue(raw,'interval','ru'),null);
}
assert.equal(ocr.readValue('+1/170xyz','interval','ru',true),null);
assert.equal(ocr.readValue('+1/170сек.','interval','ru',true).correction,false);

for(const raw of ['-17 (2.5%) ©)','-17 (2.5%) ®)','-17 (2.5%) @)']) {
  const parsed=ocr.readValue(raw,'ratio','ru',true);
  assert.deepEqual(plain(parsed.entry),{unit:'ratio',value:'-17',percent:'2.5'});
  assert.equal(parsed.correction,true);
  assert.equal(ocr.readValue(raw,'ratio','ru'),null);
}
assert.equal(ocr.readValue('-17 (2.5% ©)','ratio','ru',true),null);
