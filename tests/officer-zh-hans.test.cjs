const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const files={"data/officer-planner.js":["officerWords","officerExtraWords","officerRules1724","officerVerifiedWords","officerPowerWords","officerPowerSkillWords","officerHubWords"],"data/officer-learnable.js":["officerRulesExtra","officerActiveMechanics","officerMechanicWords","officerFortifyWords"],"data/officer-equipment-ui.js":["officerEquipmentWords","officerEquipmentNames","officerEquipmentSkillNames"]};
test('officer dictionaries keep numeric qualifiers, Traditional copy and release gating',()=>{
 const lang='zh-hans';
 for(const [p,keys] of Object.entries(files)){
  const src=fs.readFileSync(path.join(__dirname,'..',p),'utf8'); new vm.Script(src);
  const li=src.split('\n'), selected=keys.map(k=>{
   const i=li.findIndex(l=>l.includes('const '+k+'='));assert.ok(i>=0,k);
   return li[i]+(li[i+1]?.startsWith("if(typeof HubLocales==='object'")?'\n'+li[i+1]:'');
  }).join('\n');
  const scope=new Function('HubLocales',selected+'\nreturn {'+keys.join(',')+'};');
  const off=scope({normalize:()=>''}),on=scope({normalize:x=>x});
  for(const k of keys){
   assert.equal(off[k][lang],undefined,k);
   assert.equal(on[k][lang].length,off[k].zh.length,k);
   assert.deepEqual(on[k].zh,off[k].zh,k);
   assert.deepEqual(JSON.stringify(on[k][lang]).match(/\d+(?:[.,–-]\d+)*/g),JSON.stringify(off[k].zh).match(/\d+(?:[.,–-]\d+)*/g),k);
  }
 }
});
