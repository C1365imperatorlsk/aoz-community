'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {test}=require('node:test');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const ctx={};
vm.createContext(ctx);
for(const file of ['data/city-import-details.js','data/city-profile-zh-hans.js','data/city-profile-locales.js','data/city-profile-sync-locales.js']) vm.runInContext(read(file),ctx);
const a=vm.runInContext('({cityProfileWords,cityImportWords,cityVideoWords,citySyncWords,CityProfileSimplifiedCopy,CityImportDetails})',ctx);
const mark=s=>[...(s??'').matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
test('four display dictionaries have complete simplified Chinese translations',()=>{
 for(const k of ['cityProfileWords','cityImportWords','cityVideoWords','citySyncWords']){
  const en=a[k].en, zh=a[k]['zh-hans'];
  assert(zh,k+' exists');
  assert.deepEqual(Object.keys(zh).sort(),Object.keys(en).sort(),k);
  for(const i in en){assert(zh[i]?.trim(),k+'.'+i);assert.deepEqual(mark(zh[i]),mark(en[i]),k+'.'+i);}
 }
 assert.equal(a.cityProfileWords['zh-hans'].title,'我的城市');
 assert.equal(a.CityProfileSimplifiedCopy.details.stats['training.speed'],'招募速度');
 const html=read('index.html');
 assert(html.indexOf('src="data/city-profile-zh-hans.js?')<html.indexOf('src="data/city-profile-locales.js?'));
 assert(html.includes('src="data/city-profile-zh-hans.js?'));
});
test('translated stat display labels do not register an OCR language or change any numeric IDs',()=>{
 const d=a.CityImportDetails, details=a.CityProfileSimplifiedCopy.details;
 assert.deepEqual(Object.keys(details.stats).sort(),Array.from(d.stats,x=>x.id).sort());
 assert.deepEqual(Object.keys(details.sections).sort(),Object.keys(d.sections).sort());
 assert.equal(d.profile('zh-hans'),undefined);
 assert.equal(d.profile('zh').model,'chi_tra');
 assert.equal(d.stats.find(i=>i.id==='troop.long.attack').labels.zh,'遠程攻擊');
 assert.equal(details.stats['troop.long.attack'],'远程攻击');
});
