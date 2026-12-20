const assert=require('node:assert/strict');const D=require('../data/island-source');const C=require('../data/island-core');let checks=0;
const ok=(a,b)=>{assert.deepEqual(a,b);checks++};const totals=(a,b)=>Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,(a[k]||0)+(b[k]||0)]));
ok(D.deco.length,89);ok(Object.keys(D.dock).length,4);ok(D.deco.filter(x=>x.type==='sea').length,9);ok(D.deco.filter(x=>x.type==='land').length,76);ok(D.deco.filter(x=>x.type==='decor').length,4);
for(const rows of Object.values(D.dock)){for(let i=-1;i<rows.length;i++){ok(C.dock(rows,i,i).cost,{});for(let j=i+1;j<rows.length;j++){let v=C.dock(rows,i,j);ok(v.cost,totals(C.dock(rows,i,j-1).cost,C.dock(rows,j-1,j).cost));ok(v.after.power,rows[j].p);ok(v.after.luxury,rows[j].l)}}}
ok(Object.values(D.dock).reduce((s,r)=>s+C.dock(r,-1,r.length-1).cost[67240371],0),33450);
for(const item of D.deco){if(item.type==='land'){for(let i=0;i<item.rows.length;i++)for(let j=i;j<item.rows.length;j++){const v=C.land(item,i,j);ok(v.copies,item.rows.slice(i,j).reduce((s,r)=>s+r.c,0));ok(v.after.power,item.rows[j].p);}}if(item.type==='sea'){for(let i=-1;i<item.rows.length;i++)for(let j=i+1;j<item.rows.length;j++){const v=C.sea(item,i,j);ok(v.cost,totals(C.sea(item,i,j-1).cost,C.sea(item,j-1,j).cost));ok(v.after.power,item.rows[j].p)}}}
for(let i=1;i<=6;i++){ok(C.setMembers(D.deco,i).length,5);ok(C.setMembers(D.deco,i).filter(x=>x.setRows.length).length,1)}
console.log(JSON.stringify({checks,errors:0}));
// Client display and persistent unlocks: percent values are tenths, amount values are integers.
ok(C.effectNumber(50397254,466),46.6);ok(C.isPercent(50397254),true);ok(C.effectNumber(50462870,7000),7000);ok(C.isPercent(50462870),false);
const item=D.deco.find(x=>x.id===402653194);ok(C.landAt(item,4).extra,{});ok(C.landAt(item,5).extra,{'50462873':2000});ok(C.landAt(item,10).extra,{'50462873':2000});ok(C.landAt(item,14).extra,{'50462873':2000,'50462871':1000});
for(let s=1;s<=6;s++){const members=C.setMembers(D.deco,s);for(let lv=-1;lv<=14;lv++){const levels=Object.fromEntries(members.map(x=>[x.id,14]));levels[members[0].id]=lv;const got=C.setAt(D.deco,s,levels);ok(got.level,lv);ok(got.effects,lv<0?{}:Object.fromEntries([members.find(x=>x.setRows.length).setRows[lv].e]));}}
ok(C.dockRequirements(D,402653206,0),{'402653205':3});ok(C.dockRequirements(D,402653207,0),{'402653205':6});ok(C.dockRequirements(D,402653208,0),{'402653205':8});ok(C.dockRequirements(D,402653206,39),{'402653205':9});ok(C.dockRequirements(D,402653205,59),{'402653206':29,'402653207':29,'402653208':29});
console.log(JSON.stringify({totalChecks:checks,errors:0}));
const portIds=Object.keys(D.dock),max=Object.fromEntries(portIds.map(id=>[id,D.dock[id].length-1]));const plan=C.dockPlan(D,{},max);ok(plan.cost,{'67240371':33450});ok(plan.before.electro,{chance:0,damage:0});ok(plan.after.electro,{chance:35,damage:20});ok(plan.requirements,[]);ok(plan.after.power,762340);ok(plan.after.luxury,21846);ok(C.dockPlan(D,{}, {'402653208':39}).requirements,[{id:402653208,required:402653205,level:9}]);console.log(JSON.stringify({finalChecks:checks,errors:0}));

for(const [id,n,frag,cost,power,luxury,checksum] of [[402653284,60,67698899,7065,93350,3481,4018141839],[402653285,65,67698900,9815,249670,9515,765301506]]){const x=D.deco.find(x=>x.id===id);ok(x.rows.length,n);const v=C.sea(x,-1,n-1);ok(v.cost,{[frag]:cost});ok(v.after.power,power);ok(v.after.luxury,luxury);let h=2166136261;for(const ch of JSON.stringify(x.rows.map(r=>[r.p,r.q,r.c[0].c,r.l,r.e[1],r.e1?.[1]||0,r.e2?.[1]||0])))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;ok(h,checksum)}
console.log(JSON.stringify({finalChecks:checks,errors:0}));

// Verify the complete records, including effect and resource identifiers.
function canonicalIsland(x){return Array.isArray(x)?x.map(canonicalIsland):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonicalIsland(x[k])])):x}
for(const [id,expected] of [[402653284,1578142057],[402653285,2100612126]]){const rows=D.deco.find(x=>x.id===id).rows;let h=2166136261;for(const ch of JSON.stringify(canonicalIsland(rows)))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;ok(h,expected)}
console.log(JSON.stringify({finalChecks:checks,errors:0}));

const winterStar=D.deco.find(x=>x.id===402653286);
ok(winterStar.rows.length,65);
const fullStar=C.sea(winterStar,-1,64);
ok(fullStar.cost,{'67698903':9815});
ok(fullStar.after.power,249670);
ok(fullStar.after.luxury,9515);
ok(winterStar.rows[64].e,[50397255,487]);
ok(winterStar.rows[64].e1,[50397427,807]);
ok(winterStar.rows[64].e2,[50397337,153]);
