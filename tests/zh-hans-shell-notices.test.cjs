const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
let n=0;
test('inline JS parses after localization changes',()=>{
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\b(?:src|type)\s*=/.test(m[1]))continue;
  new vm.Script(m[2]); n++;
 }
 assert.ok(n>=2);
});
const lines=html.split('\n');
const sections=['hubCopy.zh=','const ntWords=','const ntWelcomeWords=','const afWords=','const fbCopy='];
function inspect(enabled){
 const snippets=sections.map(p=>{
  const i=lines.findIndex(l=>l.startsWith(p));assert.ok(i>=0,p);
  const maybe=lines[i+1];
  return lines[i]+(maybe.startsWith("if(typeof HubLocales==='object'")?'\n'+maybe:'');
 });
 const merge=lines.find(l=>l.includes('a[14]+=')&&l.includes('afWords[k][19]'));assert.ok(merge);
 return new Function('HubLocales','const hubCopy={};\n'+snippets.join('\n')+'\n'+merge+'\nreturn {hubCopy,ntWords,ntWelcomeWords,afWords,fbCopy}')({normalize:id=>enabled?id:''});
}
test('shell, downloads, subscription and feedback keep all Traditional Chinese slots and require the release gate',()=>{
 const off=inspect(false),on=inspect(true),loc='zh-hans';
 for(const key of Object.keys(off)){
  assert.equal(off[key][loc],undefined);
  assert.deepEqual(on[key].zh,off[key].zh);
  assert.deepEqual(Object.keys(on[key][loc]),Object.keys(off[key].zh),key);
  assert.deepEqual(JSON.stringify(on[key][loc]).match(/\d+(?:[–-]\d+)?/g),JSON.stringify(off[key].zh).match(/\d+(?:[–-]\d+)?/g),key);
 }
 assert.equal(on.fbCopy[loc][0],'反馈');
 assert.match(on.ntWelcomeWords[loc][0],/兑换码/);
 assert.match(on.fbCopy[loc][14],/Telegram ID.*用户名/);
});
