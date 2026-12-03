const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const gate=enabled=>({normalize:k=>enabled?k:''});
const island=read('data/island-locales.js'), islandUI=read('data/island-ui.js'),bio=read('biolab-preview.html');
const han='zh-hans';
test('island labels, catalog, port, names and fragments belong to the same gated registry locale',()=>{
 const body=islandUI.split('const D=islandSource')[0].split('const IslandUI=(()=>{')[1];
 const piece=islandUI.split('\n').filter(l=>l.startsWith('const fragmentArtWords=')||l.startsWith("if(typeof HubLocales==='object'")&&l.includes('fragmentArtWords')||l.startsWith('for(const [l,word]')).join('\n');
 const run=new Function('HubLocales','const islandSetNames={};\n'+island+'\n'+body+'\n'+piece+'\nreturn {words,islandSetNames,islandExtraNames}');
 const off=run(gate(false)),on=run(gate(true));
 for(const k of Object.keys(off)){
  assert.equal(off[k][han],undefined,k);
  assert.deepEqual(Object.keys(on[k][han]),Object.keys(off[k].zh),k);
  assert.deepEqual(on[k].zh,off[k].zh,k);
 }
 assert.equal(on.islandExtraNames[han][67698793].endsWith('碎片'),true);
 assert.match(on.words[han].electroDesc,/4/);
});
test('biolab localizes every quiz slot without changing any original score, resource or unlock data',()=>{
 const source=JSON.parse(bio.match(/<script id="data" type="application\/json">([\s\S]+?)<\/script>/)[1]);
 const add=bio.split('\n').find(l=>l.startsWith("if(typeof HubLocales==='object'")&&l.includes("D.ui['zh-hans']"));
 const run=new Function('HubLocales','D','L','Option',add);
 const d=structuredClone(source),options=[];
 run(gate(false),d,{add:x=>options.push(x)},function(a,b){return [a,b]});
 assert.deepEqual(d,source);assert.equal(options.length,0);
 run(gate(true),d,{add:x=>options.push(x)},function(a,b){return [a,b]});
 assert.deepEqual(options,[['简体中文',han]]);
 assert.deepEqual(Object.keys(d.ui[han]),Object.keys(source.ui.zh));
 assert.equal(d.quiz.length,39);
 for(const [i,e] of d.quiz.entries()){assert.equal(e.loc[han].length,4);delete e.loc[han];}
 delete d.ui[han];assert.deepEqual(d,source);
 for(const m of bio.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\b(?:src|type)\s*=/.test(m[1]))new vm.Script(m[2]);
});
