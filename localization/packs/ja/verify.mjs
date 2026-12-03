import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync('index.html','utf8');
const shell = vm.runInNewContext('({' + html.match(/^en:\{home:'Home',(.+)\}$/m)[0] + '}).en');
const sync = fs.readFileSync('data/city-profile-sync-locales.js','utf8');
const sources = {
 'index.html': ['hubCopy',shell],
 'data/city-profile-sync-locales.js': ['citySyncWords',vm.runInNewContext(sync+'\ncitySyncWords.en')],
};
const tokens = text => (text.match(/\$\{[^}]+\}|\{\w+\}|%[sd]|\d+/g)||[]).sort();
for (const lang of ['ja','ko','th']) {
 const pack=JSON.parse(fs.readFileSync('localization/packs/'+lang+'/messages.json','utf8'));
 assert.deepEqual(Object.keys(pack).sort(),Object.keys(sources).sort());
 for (const [path,[anchor,en]] of Object.entries(sources)){
  const entries=pack[path];
  assert.deepEqual(Object.keys(entries).sort(),Object.keys(en).map(k=>anchor+'.'+k).sort());
  for(const [key,value] of Object.entries(en)){
   const target=entries[anchor+'.'+key];
   assert.match(target,{ja:/[ぁ-ヿ一-龯]/,ko:/[가-힣]/,th:/[ก-๙]/}[lang]);
   const normalized=key==='linkDate'?value.replace('Nov','11'):value;
   assert.deepEqual(tokens(target.replace('พฤศจิกายน','11')),tokens(normalized),key);
  }
 }
 console.log(lang,Object.values(pack).reduce((n,g)=>n+Object.keys(g).length,0));
}
