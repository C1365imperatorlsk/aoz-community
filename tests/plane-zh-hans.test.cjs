const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),ui=read('data/plane-ui.js'),html=read('index.html');
const vars=["planeNames","planeWords","planeAttributes","planeActiveDescriptions","planeActiveLabels","planeHelp","planeNavigationCopy","planeEffectSpecificLabels"];
function extract(src,starts){const ls=src.split('\n');return [...new Set(starts.map(k=>{const i=ls.findIndex(l=>l.includes(k));assert.ok(i>=0,k);return i;}))].map(i=>ls[i]+(ls[i+1]?.startsWith("if(typeof HubLocales==='object'")?'\n'+ls[i+1]:'')).join('\n');}
function dictionaries(released) {
 const gate={normalize:id=>released?id:''};
 const a=new Function('HubLocales',extract(ui,vars.map(n=>n+'={"ru":'))+'\nreturn {'+vars.join(',')+'};')(gate);
 const block=extract(html,['const data={"xp":[300,900']);
 const b=new Function('HubLocales','$',block+'\nreturn words;')(gate,()=>({}));
 return {...a,base:b};
}
test('aircraft locale remains gated and retains matching slots, units and numeric qualifiers',()=>{
 const off=dictionaries(false),on=dictionaries(true),lang='zh-hans';
 for(const [k,org] of Object.entries(off)){
  assert.equal(org[lang],undefined,k);
  assert.equal(on[k][lang].length,org.zh.length,k);
  assert.deepEqual(on[k].zh,org.zh,k);
  assert.deepEqual(JSON.stringify(on[k][lang]).match(/\d+(?:[.,–-]\d+)*/g),JSON.stringify(org.zh).match(/\d+(?:[.,–-]\d+)*/g),k);
 }
 assert.match(html,/战机数据加载失败。','重新加载/);
 new vm.Script(ui);
});
