const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Core=require('../data/city-goals/core.js'), make=require('../data/city-goals/adapter.js').make;
const rdata=require('../data/expansion/recruitment-data.js'),rcore=require('../data/expansion/recruitment-core.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'../hub-app.html'),'utf8');
const db=JSON.parse(html.match(/^const db=(.*);$/m)[1]);
const {calculate,cityPlan}=require('../data/building-core.js');
const adapter=make({meta:db.names,table:db.global,cityPlan,knownTimes:{},units:rdata.units,recruitCore:rcore});
const build=(id,building,target)=>({id,kind:'build',building,target}),recruit=(id,unit,quantity)=>({id,kind:'recruit',unit,quantity});
const v=items=>({schema:1,items,universal:true});
test('ten goals, ordering, validation and nonmutating change',()=>{
 const items=Array.from({length:10},(_,i)=>build('target-'+i,'main',i+30));
 assert.equal(Core.parse(v(items)).items.length,10);
 const edit=Core.edit(v(items),{type:'move',id:'target-2',by:-1});assert.equal(edit.items[1].id,'target-2');assert.equal(items[1].id,'target-1');
 assert.equal(Core.parse(v([items[0],items[0]])),null);
 assert.equal(Core.parse({schema:2,items}),null);
 assert.equal(Core.edit(v(items),{type:'move',id:items[0].id,by:-1}),null);
});
test('one reserve across several goals, moving priorities reallocates, unknown stock is not zero',()=>{
 const input=v([recruit('q1',33619971,2),recruit('q2',33619971,2)]);
 const snap={levels:{main:34,camp:30},stock:{food:90},speedups:{recruitment:{n:10},universal:{n:10}},recruitSpeed:0};
 const z=Core.calculate(input,snap,adapter);
 assert.equal(z.slots[0].rows.food.reserved,60);assert.equal(z.slots[1].rows.food.reserved,30);assert.equal(z.totals.food.missing,30);
 assert.equal(z.slots[0].rows.oil.missing,null);assert.equal(snap.stock.food,90);
 assert.deepEqual(z.slots[0].times[0].usage,{recruitment:10,universal:10});assert.equal(z.slots[1].times[0].missing,20);
 const moved=Core.calculate(Core.edit(input,{type:'move',id:'q2',by:-1}),snap,adapter);assert.equal(moved.slots[0].item.id,'q2');assert.equal(moved.slots[0].rows.food.reserved,60);
});
test('Global Hall 36 and Factory 35 share dependencies in either order',()=>{
 const order=[build('hall','main',36),build('factory','factory',35)];
 const snap={levels:{main:34,factory:34,camp:30},stock:{food:2500000000}};
 const a=Core.calculate(v(order),snap,adapter),b=Core.calculate(v(order.slice().reverse()),snap,adapter);
 const steps=p=>p.slots.flatMap(r=>r.tasks.map(x=>x.key+':'+x.level));
 assert.equal(steps(a).length,new Set(steps(a)).size);assert.deepEqual(new Set(steps(a)),new Set(steps(b)));
 assert.equal(a.levels.main,36);assert.equal(a.levels.factory,35);assert.equal(a.totals.food.needed,b.totals.food.needed);
});
test('unknown earlier cost never makes later result look certain',()=>{
 const snap={levels:{main:20},stock:{food:100}};
 const a={quote:x=>x.id==='a'?{incomplete:true}:{cost:{food:20}}};
 const z=Core.calculate(v([build('a','main',21),build('b','main',22)]),snap,a);
 assert(z.slots[1].blockedPrior);assert(z.slots[1].rows.food.lowerBound);assert(z.totals.food.lowerBound);
});
test('unknown specialized acceleration does not reserve shared universal',()=>{
 const snap={levels:{main:34,camp:30},stock:{food:60,oil:12},speedups:{universal:{n:100}},recruitSpeed:0};
 const z=Core.calculate(v([recruit('a',33619971,2)]),snap,adapter);
 assert.equal(z.slots[0].times[0].missing,null);assert.equal(z.speedup.universal,100);
});
test('screen timer takes precedence and bio does not spend regular boosts',()=>{
 const s={levels:{main:34,camp:30},stock:{food:60,oil:12},speedups:{recruitment:{n:60},universal:{n:30}},recruitSpeed:400,bioSpeed:4};
 const z=Core.calculate(v([{...recruit('a',33619971,2),observed:120},recruit('bio',33620365,3)]),s,adapter);
 assert.equal(z.slots[0].times[0].needed,120);assert.equal(z.slots[0].times[0].missing,30);assert.equal(z.slots[0].times[0].estimated,false);
 assert.equal(z.slots[1].times.length,0);
});
test('recruitment requirements follow the goal without changing the resource total',()=>{
 const u=rdata.units.find(x=>x.prerequisites.length);
 const z=Core.calculate(v([recruit('tech',u.id,5)]),{levels:{main:41,garage:41},stock:{food:999999}},adapter);
 assert.deepEqual(z.slots[0].requirements,u.prerequisites);
 assert.equal(z.slots[0].verification,true);
 require('../data/expansion/recruitment-names.js');
 const ids='en ru es vi ar zh zh-hans hr it pt de nl fr ja ko th tr pl ms id'.split(' ');
 for(const lang of ids)for(const row of rdata.units){
   assert(AOZRecruitmentLabel(row,lang));
   for(const p of row.prerequisites)assert(AOZRecruitmentRequirementName(p,lang));
 }
 assert.equal(AOZRecruitmentRequirementName({id:83886410},'es'),'Escudo');
 assert.equal(AOZRecruitmentRequirementName({id:83886410},'ru'),'Щит');
});

test('building totals skip pre-unlock workshop levels and preserve known and missing steps', () => {
  const table = {
    12: {cost:[90,0,0,0,0], req:[]},
    13: {cost:[10,0,0,0,0], badges:2, req:[['main',13]], status:'review'},
    15: {cost:[20,0,0,0,0], badges:3, req:[['main',15]]}
  };
  assert.deepEqual(calculate(table, 11, 15, 'workshop'), {
    missing:[14], review:[13], known:[13,15], total:[30,0,0,0,0],
    requirements:{main:15}, badges:5
  });
});
