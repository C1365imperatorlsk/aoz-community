const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const bundled=fs.readFileSync(require('node:path').join(__dirname, '../data/technology-data.js'),'utf8')+'\n'+fs.readFileSync(require('node:path').join(__dirname, '../data/technology-locales.js'),'utf8');
const inspect=(enable)=>vm.runInNewContext(bundled+`
  const ids=[...new Set(technologyData.flatMap(item=>item.rows.flatMap(r=>[r.eg,r.eid,r.eff?.t]).filter(Boolean)))];
  const allNames=technologyData.map(item=>[techName(item,'zh-hans'),techName(item,'zh')]);
  const effects=ids.map(id=>[id,techEffectName(id,'zh-hans'),techEffectName(id,'zh')]);
  ({langs:[...techLanguages],words:techWords['zh-hans'],traditional:techWords.zh,allNames,effects,desc:Object.values(techSkillDescriptions).map(r=>r['zh-hans'])})
`,{HubLocales:{normalize:id=>id==='zh-hans'&&enable?id:''}});
test('draft is gated unless shared release registry opts in',()=>{
 const off=inspect(false);
 assert.equal(off.langs.includes('zh-hans'),false);
 assert.equal(off.words,undefined);
 const on=inspect(true);
 assert.equal(on.langs.at(-1),'zh-hans');
 assert.equal(on.words.current,'当前等级');
 assert.equal(on.traditional.current,'目前等級');
});
test('every technology and known effect has a Simplified Chinese string',()=>{
 const a=inspect(true);
 assert.deepEqual(Object.keys(a.words).sort(), Object.keys(a.traditional).sort());
 assert.equal(a.allNames.length,139);
 assert.ok(a.allNames.every(([v])=>/\p{Script=Han}|^GPS/u.test(v)));
 const known=a.effects.filter(([id,v,hant])=>/\p{Script=Han}/u.test(hant??''));
 assert.ok(known.length>=20);
 assert.ok(known.every(([id,v])=>/\p{Script=Han}/u.test(v??'')));
 assert.ok(a.desc.every(v=>/\p{Script=Han}/u.test(v??'')));
});
