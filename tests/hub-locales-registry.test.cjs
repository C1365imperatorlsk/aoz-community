'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const repo = path.join(__dirname,'..');
const read = file => fs.readFileSync(path.join(repo,file),'utf8');
function registry() {
  return vm.runInNewContext(read('data/hub-locales.js') + '\n;HubLocales');
}
const current = ['ru','en','es','vi','ar','zh','hr','it','pt'];
const planned = ['de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'];
test('twenty unique names, tags and flags, only the existing nine in production', () => {
  const {all, available, supported} = registry();
  assert.deepEqual([...supported], current);
  assert.deepEqual(Array.from(available,x=>x.id),current);
  assert.deepEqual(Array.from(all.filter(x=>!x.released),x=>x.id),planned);
  assert.equal(new Set(all.map(x=>x.id)).size,20);
  assert.equal(new Set(all.map(x=>x.tag)).size,20);
  for (const x of all) {
    assert.equal(Intl.getCanonicalLocales(x.tag)[0],x.tag);
    assert(x.label && /^\p{Regional_Indicator}{2}$/u.test(x.flag));
    assert(Object.isFrozen(x));
  }
  assert.equal(all.find(x=>x.id==='pt').flag,'🇧🇷');
  assert.equal(all.find(x=>x.id==='ar').direction,'rtl');
});
test('Chinese scripts do not alias each other, old preferences remain usable', () => {
  const {identify, normalize} = registry();
  for (const input of ['zh','zh-hant','zh-Hant-CN','zh-HK','zh-MO','zh_TW']) {
    assert.equal(identify(input),'zh',input);
    assert.equal(normalize(input),'zh',input);
  }
  for (const input of ['zh-CN','zh-SG','zh-Hans-TW','zh-hans','ZH_my']) {
    assert.equal(identify(input),'zh-hans',input);
    assert.equal(normalize(input),'',input);
  }
  assert.equal(normalize('pt-PT'),'pt');
  assert.equal(normalize('ru-RU'),'ru');
  assert.equal(normalize('nl-NL'),'');
  assert.equal(identify('in-ID'),'id');
  for(const input of [null,4,'','zh-XX','unknown']) assert.equal(normalize(input),'');
});
test('root uses registry for language detection without exposing unready locales', () => {
  const root=read('index.html');
  assert(root.indexOf('src="data/hub-locales.js?')>=0);
  assert(root.indexOf('src="data/hub-locales.js?')<root.indexOf('src="data/language-picker.js?'));
  const code=root.slice(root.indexOf('const hubSupportedLanguages'),root.indexOf('function hubInitialLanguage()'));
  const pick=vm.runInNewContext(read('data/hub-locales.js')+'\n'+code+'\n;hubPickLanguage');
  assert.equal(pick('zh','','zh-CN',[]),'zh');
  assert.equal(pick('','','zh-CN',['ru']),'en');
  assert.equal(pick('','','',['fr-CA','pt-BR']),'pt');
  assert.equal(pick('ja','','en',[]),'en');
});
