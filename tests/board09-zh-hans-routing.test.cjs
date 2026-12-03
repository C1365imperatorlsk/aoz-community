const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const {stripTypeScriptTypes}=require('node:module');
const ts=fs.readFileSync(path.join(__dirname,'../backend/aoz-board/index.ts'),'utf8');
const localeLine=ts.split('\n').find(l=>l.startsWith('const languageCodes='));
const region=ts.slice(ts.indexOf('function boardLanguage('),ts.indexOf('function v09Origin()'));
const load=enabled=>new Function('Deno',stripTypeScriptTypes(localeLine+'\n'+region)+'\nreturn boardLanguage;')({env:{get:k=>k==='AOZ_BOARD_ZH_HANS_ENABLED'&&enabled?'true':undefined}});
test('Simplified Chinese is distinct from Traditional and closed until storage release',()=>{
 for(const input of ['zh-Hans','zh_CN','zh-SG','zh-Hans-TW','zh-MY']){
  assert.equal(load(false)(input),null);
  assert.equal(load(true)(input),'zh-hans');
 }
 for(const flag of [true,false])for(const input of ['zh','zh-TW','zh-Hant','zh-Hant-CN','zh-HK','zh_MO'])assert.equal(load(flag)(input),'zh');
});
test('invalid language and unavailable new locales are rejected; established locale stays stable',()=>{
 for(const input of [null,'','zh-invalid','zh-CH','__proto__','en/US','de-DE'])assert.equal(load(true)(input),null);
 for(const [i,k] of [['ru-RU','ru'],['en-US','en'],['pt_BR','pt'],['it','it'],['vi','vi'],['es-MX','es'],['ar-EG','ar'],['hr-HR','hr']])assert.equal(load(false)(i),k);
});
