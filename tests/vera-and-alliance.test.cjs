'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const context = vm.createContext({});
for (const name of ['hub-locales','officer-equipment','officer-equipment-ui','officer-extra-stats','officer-learnable','officer-planner','expansion/updates/copy','expansion/updates/update']) {
  vm.runInContext(read('data/'+name+'.js'),context);
}
const {D,gear,cost,stages,unit,spell,mastery,locales,copy,extend} = vm.runInContext(`({
  D:officerSource, gear:officerEquipmentData.eq, cost:officerBreakthroughCost, stages:officerStarRows,
  unit:officerEffectText, spell:officerActiveText, mastery:officerAuditData.ability,
  locales:HubLocales.supported,copy:HubUpdateCopy.messages,extend:HubUpdateCopy.extend
})`,context);
const vera = D.roster.find(r=>r[0]===218103856);
test('Officer and breakthrough boundaries',()=>{
  assert.equal(D.roster.filter(r=>r[0]===vera[0]).length,1);
  assert.equal(vera[4],6);
  assert.equal(stages(D,vera).length,26);
  assert.equal(stages(D,vera).at(-1).v,480);
  assert.equal(mastery[4][17]+stages(D,vera).find(x=>x.star===3 && x.stage===2).v,446);
  const costs=[50,20,22,24,26,28,30,33,36,39,42,46,50,54,58,66,76,88];
  for(let a=0;a<=18;a++)for(let b=a;b<=18;b++)
    assert.equal(cost(D,vera,a,b),costs.slice(a,b).reduce((x,y)=>x+y,0));
  for(const [a,b] of [[-1,5],[3,2],[5,19],[1.5,2]])assert.throws(()=>cost(D,vera,a,b),/Breakthrough/);
  assert.equal(spell(vera[7],184),'184×');
  assert.equal(unit(50397430,40),'4%');
  assert.equal(unit(50397244,75),'7.5%');
  assert.equal(unit(50462871,1500),'1500');
});
test('Both equipment paths include the complete upgrade range',()=>{
  const parts=gear.filter(x=>x.owner===vera[0]);
  assert.equal(parts.length,2);
  for(const {levels} of parts){
    assert.equal(levels.length,40);
    assert.equal(levels.reduce((n,r)=>n+r[1],0),12045);
    assert.equal(levels[0][2],4660);
    assert.equal(levels.at(-1)[2],196000);
    assert.equal(levels.at(-1)[5].length,2);
  }
});
test('All supported languages cover the update and the embedded dictionaries',()=>{
  const embedded=JSON.parse(read('index.html').match(/<script\b[^>]*id="localPreviewCopy"[^>]*>([\s\S]*?)<\/script>/)[1]);
  for(const id of locales){
    assert.deepEqual(Object.keys(copy[id]).sort(),Object.keys(copy.en).sort());
    for(const word of Object.values(copy[id])){
      assert.ok(word.trim());
      assert.doesNotMatch(word,/\b(?:Global|V1|V3|undefined|NaN)\b/);
    }
    const t=embedded[id]?.tables||vm.runInContext(`({officerLocalizedNames:officerLocalizedNames['${id}'],officerActiveMechanics:officerActiveMechanics['${id}'],officerEquipmentNames:officerEquipmentNames['${id}']})`,context);
    if(embedded[id])extend(id,t);
    assert.equal(t.officerLocalizedNames[0][24],copy[id].strike);
    assert.equal(t.officerLocalizedNames[2][45],copy[id].flight);
    assert.equal(t.officerActiveMechanics[24],copy[id].skill);
    assert.equal(t.officerEquipmentNames[48],copy[id].drone);
  }
});
test('Update search links use each active language and address the exact section',()=>{
  const embedded=JSON.parse(read('index.html').match(/<script\b[^>]*id="localPreviewCopy"[^>]*>([\s\S]*?)<\/script>/)[1]);
  for(const id of locales){
    Object.assign(context,{document:{getElementById:()=>({value:id})},lang:()=>id,aozPreviewTables:embedded[id]?.tables});
    const rows=vm.runInContext('HubUpdate.searchEntries(s=>s)',context);
    const m=copy[id];
    for(const key of ['scales','origin','starlight','sumer','night','daily','fragment','choose','starveil','nightstar']){
      const row=rows.find(r=>r.option.updateTarget===key);
      assert.ok(row?.title.includes(m[key]),id+' '+key);
      assert.equal(row.k,['fragment','choose','starveil','nightstar'].includes(key)?'officer':'allianceDecor');
    }
    assert.equal(new Set(rows.map(r=>r.option.updateTarget).filter(k=>/^goal[0-7]$/.test(k))).size,8);
    assert.ok(rows.find(r=>r.option.updateTarget==='flag').extra.includes(m.flagRule));
    for(const name of [m.rewards,m.gold,m.stone]){
      const ref=rows.find(r=>r.title===name&&r.k==='updateNews')?.option.reference;
      assert.equal(ref.title,m.rewards);
      assert.equal(ref.owners[1],m.gold+' · 5 × 100 · 6 × 200 · 5 × 500');
      assert.equal(ref.owners[2],m.stone+' · × 10 · × 20');
    }
    assert.ok(rows.every(r=>!/(undefined|NaN)/.test(r.title+' '+r.extra)));
  }
});
