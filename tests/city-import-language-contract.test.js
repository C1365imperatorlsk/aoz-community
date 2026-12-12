'use strict';
// Contract test for every app language. Text recognition is controlled here;
// image accuracy and model availability require separate actual OCR acceptance.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
const context = vm.createContext({});
for (const name of ['city-import-details','city-import-core','city-profile-locales'])
  vm.runInContext(fs.readFileSync(path.join(root,'data',name+'.js'),'utf8'),context);
const {screen,core,words,videoWords} = vm.runInContext('({screen:CityImportDetails,core:CitySmartImport,words:cityImportWords,videoWords:cityVideoWords})',context);
const languages = Array.from(screen.languages); // OCR sources are not the UI locale inventory.
const plain = value => JSON.parse(JSON.stringify(value));
const keys = value => Object.keys(value).sort();
const expected = [...languages].sort();
const examples = {split:'9+116',integer:'+235',percent:'-42.75%',ratio:'+43 (9.5%)',hourly:'300/h+67.75/h',interval:'+2/90s'};
test('shared OCR profiles, dictionaries and both import interfaces match',()=>{
  for(const table of [screen.profiles,screen.model,screen.title,...Object.values(screen.sections)])
    assert.deepEqual(keys(table),expected);
  assert.deepEqual([...screen.languages].sort(),expected);
  assert.equal(new Set(screen.stats.map(s=>s.id)).size,screen.stats.length);
  for(const stat of screen.stats){
    assert.deepEqual(keys(stat.labels),expected,stat.id);
    for(const lang of languages)assert.ok(stat.labels[lang].trim(),lang+' '+stat.id);
  }
  for(const [id,aliases] of Object.entries(screen.aliases)){
    assert.ok(screen.stats.some(s=>s.id===id));
    for(const [lang,entries] of Object.entries(aliases)){
      assert.ok(languages.includes(lang));
      assert.ok(entries.length&&entries.every(x=>typeof x==='string'&&x.trim()));
    }
  }
  for(const lang of languages){
    const p=screen.profile(lang);
    assert.ok(p.name&&/^[a-z_]{3,12}$/.test(p.model));
    assert.equal(screen.model[lang],p.model);
    assert.deepEqual(plain(screen.modelsFor(lang)),p.model==='eng'?['eng']:[p.model,'eng']);
    assert.ok(['ltr','rtl'].includes(p.direction));
    assert.ok(p.units.length===2&&p.units.every(x=>typeof x==='string'&&x.trim()));
    assert.ok(typeof p.parallelAllowed==='boolean');
    for(const key of ['beta','arabicBetaHint','arabicBetaReview'])assert.ok(videoWords[lang][key]?.trim(),lang+' '+key);
  }
  for(const lang of [...languages,'ka']){
    for(const table of [words,videoWords]){
      assert.deepEqual(keys(table[lang]),keys(table.en));
      for(const key of keys(table.en)){
        assert.ok(table[lang][key].trim(),lang+' '+key);
        const placeholders=s=>[...s.matchAll(/\{(\w+)\}/g)].map(x=>x[1]).sort();
        assert.deepEqual(placeholders(table[lang][key]),placeholders(table.en[key]),lang+' '+key);
      }
    }
  }
  assert.equal(screen.profile('ka'),undefined);
  for(const table of [words,videoWords])assert.deepEqual(keys(table),[...languages,'ka'].sort());
  assert.equal(screen.profile('__proto__'),undefined);
  assert.deepEqual(plain(screen.modelsFor('unlisted')),['eng']);
  assert.deepEqual(plain(screen.discoveryLanguages('global')),['ru','ar','zh','vi']);
  assert.deepEqual(plain(screen.discoveryLanguages('v3')),['zh','ru','ar','vi']);
});
test('all languages and all stat formats use the same dictionary for screenshots and video',()=>{
  let values=0;
  for(const lang of languages){
    const tokens=screen.stats.map(stat=>{
      const entry=core.readValue(examples[stat.unit],stat.unit,'en').entry;
      const value=core.format(entry,lang);
      assert.deepEqual(plain(core.readValue(value,stat.unit,lang).entry),plain(entry),lang+' '+stat.id);
      return {label:stat.labels[lang],value,confidence:98};
    });
    const make=()=>{
      const obs=core.observation([{label:screen.title[lang],value:'',header:true,confidence:98},...tokens],lang);
      assert.equal(obs.lang,lang);
      assert.equal(obs.found.length,screen.stats.length);
      return obs;
    };
    const screenshots=core.combine([make(),make()]);
    const video=core.combineVideo(['a','b'].map(frameFingerprint=>{
      const obs=make();obs.frameFingerprint=frameFingerprint;obs.sourceIndex=0;
      obs.found.forEach(row=>row.videoEvidence=true);return obs;
    }));
    const entries=rows=>plain(rows.map(row=>[row.stat.id,row.readings[0].entry]));
    assert.equal(screenshots.length,screen.stats.length);
    assert.deepEqual(entries(video),entries(screenshots),lang);
    assert.ok(video.every(row=>core.completeEntry(row.readings[0].entry)));
    values+=video.length;
  }
  console.log('Shared dictionary and value roundtrip: '+values+' stats across '+languages.length+' languages');
});

test('Eastern Arabic and Persian written numerals roundtrip all six stat formats',()=>{
  const cases=[
    ['integer','+235','+٢٣٥'],
    ['percent','-42.75%','−٤٢٫٧٥٪'],
    ['split','9+116','٩+١١٦'],
    ['ratio','+43 (9.5%)','+٤٣ (٩٫٥٪)'],
    ['hourly','300/h+67.75/h','٣٠٠/ساعة+٦٧٫٧٥/ساعة'],
    ['interval','+2/90s','+٢/٩٠ ث']
  ];
  const persian=s=>s.replace(/[٠-٩]/g,c=>'۰۱۲۳۴۵۶۷۸۹'[c.charCodeAt(0)-1632]);
  for(const [unit,western,eastern] of cases){
    const expected=plain(core.readValue(western,unit,'en').entry);
    for(const raw of [eastern,persian(eastern)]){
      assert.deepEqual(plain(core.readValue(raw,unit,'ar').entry),expected);
      assert.deepEqual(plain(core.readValue(core.format(expected,'ar'),unit,'ar').entry),expected);
    }
  }
  // The test covers text normalization, not pixel recognition or new Persian labels.
  assert.equal(core.readValue('+١٬٢٣٪','percent','ar',true),null);
});
