const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const sources={html:read('index.html'),aux:read('data/titan-talents/empress-planner.js')};
const regions={aux:["etCopy","etNames","epWords","epDescriptions","epExtra","epRedNames","epMoreDescriptions","ttCopy","ttVerifiedCopy","edWords","epBattleText","titanAuditCopy","titanEffectAuditText","edAwakeDesc","teCopy","teCrownCopy","teLegCopy","teTailCopy","teWeaponCopy","teGateCopy","msNames","msEffectText","msSkinText"],html:["tArtworkCopy","tvWords","tvEvoCopy","titanCopy"]};
const capture=(type,enabled)=>{
 const source=sources[type],lines=source.split('\n'),keys=regions[type],used=new Set();
 for(const name of keys){
   const i=lines.findIndex(l=>l.includes(name==='titanCopy'?'titanCopy.zh=':name+'={'));
   assert.ok(i>=0,name); used.add(i);
   if(lines[i+1]?.startsWith("if(typeof HubLocales==='object'"))used.add(i+1);
 }
 if(type==='html')used.add(lines.findIndex(l=>l.startsWith('const titanCopy={')));
 const snippets=[...used].sort((a,b)=>a-b).map(i=>lines[i]).join('\n');
 return new Function('HubLocales',snippets+'\nreturn {'+keys.join(',')+'}')( {normalize:id=>enabled?id:''} );
};
test('known titan UI dictionaries are complete only with the shared release gate',()=>{
 for(const type of Object.keys(regions)){
  const gated=capture(type,false),active=capture(type,true);
  for(const k of regions[type]){
   assert.equal(gated[k]['zh-hans'],undefined,k);
   const raw=active[k]['zh-hans'],trad=gated[k].zh;
   assert.deepEqual(active[k].zh,trad,k);
   assert.equal(typeof raw,typeof trad,k);
   assert.deepEqual(Object.keys(raw),Object.keys(trad),k);
   assert.deepEqual(JSON.stringify(raw).match(/\d+(?:[.,–-]\d+)*/g),JSON.stringify(trad).match(/\d+(?:[.,–-]\d+)*/g),k);
  }
 }
});
test('titan script and inline scripts parse',()=>{
 new vm.Script(sources.aux);
 for(const m of sources.html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\b(?:src|type)\s*=/.test(m[1]))new vm.Script(m[2]);
});
