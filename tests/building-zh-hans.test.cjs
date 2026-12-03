const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const lines=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').split('\n');
const starts=['const db=','const tx=','const numberLocales=','const plannerText=','const durationCopy=','tx.zh=','plannerText.zh=','durationCopy.zh=',' const words={"ru":["Центр',' const extraWords=',' const bcEffectIds=',' const bcUnitCopy='];
const selected=starts.flatMap(p=>{const i=lines.findIndex(l=>l.startsWith(p));assert.ok(i>=0,p);return lines[i+1]?.startsWith("if(typeof HubLocales==='object'")?[lines[i],lines[i+1]]:[lines[i]];});
const read=new Function('HubLocales',selected.join('\n')+'\nreturn {tx,plannerText,durationCopy,names:db.names,numberLocales,words,extraWords,bcEffectLabels,bcEffectCopy,bcUnitCopy};');
const release={normalize:id=>id}, gated={normalize:()=>''};
test('the building locale is included only through the global release gate',()=>{
 const inactive=read(gated), active=read(release), locale='zh-hans';
 assert.equal(active.numberLocales[locale],'zh-Hans');
 assert.match(active.tx[locale].heading,/建筑/);
 for(const key of ['tx','plannerText','durationCopy','words','extraWords','bcEffectLabels','bcEffectCopy','bcUnitCopy']){
  assert.equal(inactive[key][locale],undefined);
  assert.deepEqual(Object.keys(active[key][locale]).sort(),Object.keys(inactive[key].zh).sort());
  assert.deepEqual(active[key].zh,inactive[key].zh);
 }
 assert.equal(Object.values(active.names).filter(n=>n[locale]).length,20);
});

