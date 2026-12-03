const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),test=require('node:test');
const {stripTypeScriptTypes}=require('node:module');
const s=fs.readFileSync(path.join(__dirname,'../backend/aoz-notifications/index.ts'),'utf8');
const pre=s.slice(s.indexOf('const langs='),s.indexOf('Deno.serve('));
const context=enabled=>new Function('Deno',stripTypeScriptTypes(pre)+'\nreturn {langs,template};')({env:{get:k=>k==='AOZ_NOTIFICATIONS_ZH_HANS_ENABLED'&&enabled?'true':undefined}});
test('subscription locale and campaign preview stay gated until explicitly enabled',()=>{
 assert.equal(context(false).langs.includes('zh-hans'),false);
 assert.equal(context(true).langs.includes('zh-hans'),true);
 assert.equal(context(false).langs.includes('zh'),true);
});
test('both Chinese notification templates preserve the gift code and have distinct copy',()=>{
 const t=context(true).template, code='AOZ_TEST';
 const s=t('zh-hans','global',code), trad=t('zh','global',code);
 assert.match(s.text,/兑换码/);assert.match(trad.text,/禮包碼/);
 assert.equal(s.reply_markup.inline_keyboard[0][0].copy_text.text,code);
 assert.equal(trad.reply_markup.inline_keyboard[0][0].copy_text.text,code);
 assert.equal(s.reply_markup.inline_keyboard[1][0].url,trad.reply_markup.inline_keyboard[1][0].url);
});
